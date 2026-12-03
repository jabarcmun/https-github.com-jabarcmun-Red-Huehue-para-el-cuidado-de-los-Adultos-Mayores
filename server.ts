import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { requireAuth, type AuthenticatedRequest } from './server/services/authMiddleware.ts';
import {
  ALERT_CADENCE_RULES,
  evaluateAlertSchedules,
} from './server/services/alertSchedulerService.ts';
import {
  dispatchExternalNotification,
  getDispatchHistory,
  getGatewayCapabilities,
} from './server/services/messagingGatewayService.ts';
import {
  buildOtpAuthUri,
  generateBase32Secret,
  issueOtpChallenge,
  verifyOtpChallenge,
} from './server/services/mfaService.ts';
import {
  attachSignalingServer,
  broadcastAlertEvent,
  getSignalingStats,
} from './server/services/signalingService.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Microservice 0: Health & Auto-Scaling Readiness Probe
  app.get('/api/health', (_req, res) => {
    res.json({
      service: 'red-huehueteotl-gateway',
      status: 'healthy',
      timestamp: new Date().toISOString(),
      microservices: {
        alertScheduler: 'active',
        messagingGateway: 'active',
        mfaService: 'active',
        webrtcSignaling: getSignalingStats(),
      },
    });
  });

  // Microservice 1: Alert Cadence Scheduler
  app.get('/api/scheduler/cadences', (_req, res) => {
    res.json({ rules: ALERT_CADENCE_RULES });
  });

  app.post('/api/scheduler/evaluate', requireAuth, (req: AuthenticatedRequest, res) => {
    const lastContactHours = Number(req.body?.lastContactHours ?? 8);
    const daysSinceVisit = Number(req.body?.daysSinceVisit ?? 7);
    if (
      Number.isNaN(lastContactHours) ||
      Number.isNaN(daysSinceVisit) ||
      lastContactHours < 0 ||
      daysSinceVisit < 0
    ) {
      res.status(400).json({ error: 'Parámetros de evaluación inválidos.' });
      return;
    }
    res.json({
      evaluatedAt: new Date().toISOString(),
      schedules: evaluateAlertSchedules(lastContactHours, daysSinceVisit),
    });
  });

  // Microservice 2: External Messaging & Push Gateway
  app.get('/api/messaging/capabilities', requireAuth, (_req, res) => {
    res.json({
      capabilities: getGatewayCapabilities(),
    });
  });

  app.get('/api/messaging/history', requireAuth, (_req, res) => {
    res.json({
      records: getDispatchHistory(30),
    });
  });

  app.post('/api/messaging/dispatch', requireAuth, async (req: AuthenticatedRequest, res) => {
    const circleId = typeof req.body?.circleId === 'string' ? req.body.circleId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 500) : '';
    const alertColor = req.body?.alertColor;
    const targetRolesRaw = Array.isArray(req.body?.targetRoles) ? req.body.targetRoles : [2, 3];
    const channelsRaw = Array.isArray(req.body?.channels) ? req.body.channels : ['push'];
    const recipientPhone =
      typeof req.body?.recipientPhone === 'string' ? req.body.recipientPhone.trim().slice(0, 30) : undefined;

    if (!circleId || !title || !body) {
      res.status(400).json({ error: 'circleId, title y body son obligatorios.' });
      return;
    }

    const allowedChannels = ['sms', 'whatsapp', 'webhook', 'push'] as const;
    const channels = channelsRaw.filter(
      (c: unknown): c is (typeof allowedChannels)[number] =>
        typeof c === 'string' && (allowedChannels as readonly string[]).includes(c)
    );
    const targetRoles = targetRolesRaw
      .filter((r: unknown): r is number => typeof r === 'number' && r >= 1 && r <= 5)
      .slice(0, 5);

    const records = await dispatchExternalNotification({
      circleId,
      alertColor,
      title,
      body,
      targetRoles: targetRoles.length > 0 ? targetRoles : [2, 3],
      channels: channels.length > 0 ? channels : ['push'],
      recipientPhone,
    });

    broadcastAlertEvent(circleId, {
      color: alertColor || 'red',
      title,
      description: body,
      targetRoles,
    });

    res.json({
      dispatched: records,
      capabilities: getGatewayCapabilities(),
    });
  });

  // Microservice 3: Multi-Factor Authentication (TOTP / OTP)
  app.post('/api/mfa/enroll', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const email = req.user!.email || 'usuario@redhuehueteotl.org';
    const secret = generateBase32Secret(20);
    const otpauthUri = buildOtpAuthUri(email, secret);
    const challenge = issueOtpChallenge(uid, secret);
    res.json({
      secret,
      otpauthUri,
      challengeToken: challenge.challengeToken,
      expiresAt: challenge.expiresAt,
      currentOtpPreview: challenge.previewHint,
    });
  });

  app.post('/api/mfa/challenge', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const secret =
      typeof req.body?.secret === 'string' && req.body.secret.length >= 16
        ? req.body.secret
        : generateBase32Secret(20);
    const challenge = issueOtpChallenge(uid, secret);
    res.json({
      challengeToken: challenge.challengeToken,
      expiresAt: challenge.expiresAt,
      currentOtpPreview: challenge.previewHint,
    });
  });

  app.post('/api/mfa/verify', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const secret = typeof req.body?.secret === 'string' ? req.body.secret : undefined;
    const challengeToken =
      typeof req.body?.challengeToken === 'string' ? req.body.challengeToken : undefined;

    const valid = verifyOtpChallenge(uid, secret, code, challengeToken);
    if (!valid) {
      res.status(400).json({ verified: false, error: 'Código de verificación incorrecto o expirado.' });
      return;
    }
    res.json({
      verified: true,
      verifiedAt: new Date().toISOString(),
    });
  });

  const httpServer = http.createServer(app);
  attachSignalingServer(httpServer);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              const patched = code.replace(
                /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });'
              );
              if (patched !== code) {
                return { code: patched, map: null };
              }
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Red Huehuetéotl Microservices Gateway activo en http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Error iniciando Red Huehuetéotl:', err);
  process.exit(1);
});
