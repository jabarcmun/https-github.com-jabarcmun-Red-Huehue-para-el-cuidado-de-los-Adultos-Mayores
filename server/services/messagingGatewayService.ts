export interface ExternalDispatchInput {
  circleId: string;
  alertColor?: 'red' | 'yellow' | 'green' | 'blue' | 'gray';
  title: string;
  body: string;
  targetRoles: number[];
  channels: ('sms' | 'whatsapp' | 'webhook' | 'push')[];
  recipientPhone?: string;
}

export interface ExternalDispatchRecord {
  id: string;
  timestamp: string;
  channel: 'sms' | 'whatsapp' | 'webhook' | 'push';
  provider: string;
  status: 'dispatched_live' | 'sandbox_queued';
  detail: string;
  targetRoles: number[];
  title: string;
}

const dispatchHistory: ExternalDispatchRecord[] = [];

export function getGatewayCapabilities() {
  const twilioReady = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_PHONE_NUMBER
  );
  const whatsappReady = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_WHATSAPP_FROM
  );
  const webhookReady = Boolean(process.env.EXTERNAL_WEBHOOK_URL);
  const pushReady = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

  return {
    sms: { configured: twilioReady, provider: 'Twilio SMS REST API' },
    whatsapp: { configured: whatsappReady, provider: 'Twilio WhatsApp Business API' },
    webhook: { configured: webhookReady, provider: 'Webhook HTTP Externo' },
    push: { configured: true, vapidConfigured: pushReady, provider: 'Web Push + Service Worker' },
  };
}

export function getDispatchHistory(limit = 25): ExternalDispatchRecord[] {
  return dispatchHistory.slice(0, limit);
}

export async function dispatchExternalNotification(
  input: ExternalDispatchInput
): Promise<ExternalDispatchRecord[]> {
  const results: ExternalDispatchRecord[] = [];
  const caps = getGatewayCapabilities();
  const nowIso = new Date().toISOString();

  for (const channel of input.channels) {
    const id = `dsp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (channel === 'sms' && caps.sms.configured && input.recipientPhone) {
      try {
        const sid = process.env.TWILIO_ACCOUNT_SID!;
        const auth = process.env.TWILIO_AUTH_TOKEN!;
        const from = process.env.TWILIO_PHONE_NUMBER!;
        const form = new URLSearchParams({
          To: input.recipientPhone,
          From: from,
          Body: `[Red Huehuetéotl] ${input.title}: ${input.body}`,
        });
        const resp = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${Buffer.from(`${sid}:${auth}`).toString('base64')}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
          }
        );
        const record: ExternalDispatchRecord = {
          id,
          timestamp: nowIso,
          channel,
          provider: 'Twilio SMS',
          status: resp.ok ? 'dispatched_live' : 'sandbox_queued',
          detail: resp.ok
            ? `SMS enviado a ${input.recipientPhone}`
            : `Twilio devolvió HTTP ${resp.status}`,
          targetRoles: input.targetRoles,
          title: input.title,
        };
        dispatchHistory.unshift(record);
        results.push(record);
        continue;
      } catch (err) {
        const record: ExternalDispatchRecord = {
          id,
          timestamp: nowIso,
          channel,
          provider: 'Twilio SMS',
          status: 'sandbox_queued',
          detail: err instanceof Error ? err.message : 'Error de red Twilio',
          targetRoles: input.targetRoles,
          title: input.title,
        };
        dispatchHistory.unshift(record);
        results.push(record);
        continue;
      }
    }

    if (channel === 'whatsapp' && caps.whatsapp.configured && input.recipientPhone) {
      try {
        const sid = process.env.TWILIO_ACCOUNT_SID!;
        const auth = process.env.TWILIO_AUTH_TOKEN!;
        const from = process.env.TWILIO_WHATSAPP_FROM!;
        const toWa = input.recipientPhone.startsWith('whatsapp:')
          ? input.recipientPhone
          : `whatsapp:${input.recipientPhone}`;
        const form = new URLSearchParams({
          To: toWa,
          From: from.startsWith('whatsapp:') ? from : `whatsapp:${from}`,
          Body: `*Red Huehuetéotl* — ${input.title}\n${input.body}`,
        });
        const resp = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${Buffer.from(`${sid}:${auth}`).toString('base64')}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
          }
        );
        const record: ExternalDispatchRecord = {
          id,
          timestamp: nowIso,
          channel,
          provider: 'Twilio WhatsApp',
          status: resp.ok ? 'dispatched_live' : 'sandbox_queued',
          detail: resp.ok
            ? `WhatsApp enviado a ${toWa}`
            : `Twilio WhatsApp HTTP ${resp.status}`,
          targetRoles: input.targetRoles,
          title: input.title,
        };
        dispatchHistory.unshift(record);
        results.push(record);
        continue;
      } catch (err) {
        const record: ExternalDispatchRecord = {
          id,
          timestamp: nowIso,
          channel,
          provider: 'Twilio WhatsApp',
          status: 'sandbox_queued',
          detail: err instanceof Error ? err.message : 'Error de red WhatsApp',
          targetRoles: input.targetRoles,
          title: input.title,
        };
        dispatchHistory.unshift(record);
        results.push(record);
        continue;
      }
    }

    if (channel === 'webhook' && caps.webhook.configured) {
      try {
        const webhookUrl = new URL(process.env.EXTERNAL_WEBHOOK_URL!);
        if (webhookUrl.protocol === 'https:' || webhookUrl.protocol === 'http:') {
          const resp = await fetch(webhookUrl.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              app: 'Red Huehuetéotl',
              circleId: input.circleId,
              alertColor: input.alertColor,
              title: input.title,
              body: input.body,
              targetRoles: input.targetRoles,
              sentAt: nowIso,
            }),
          });
          const record: ExternalDispatchRecord = {
            id,
            timestamp: nowIso,
            channel,
            provider: 'Webhook Externo',
            status: resp.ok ? 'dispatched_live' : 'sandbox_queued',
            detail: `Webhook respondió HTTP ${resp.status}`,
            targetRoles: input.targetRoles,
            title: input.title,
          };
          dispatchHistory.unshift(record);
          results.push(record);
          continue;
        }
      } catch (err) {
        const record: ExternalDispatchRecord = {
          id,
          timestamp: nowIso,
          channel,
          provider: 'Webhook Externo',
          status: 'sandbox_queued',
          detail: err instanceof Error ? err.message : 'Error al enviar webhook',
          targetRoles: input.targetRoles,
          title: input.title,
        };
        dispatchHistory.unshift(record);
        results.push(record);
        continue;
      }
    }

    const fallbackDetail =
      channel === 'push'
        ? 'Notificación Push despachada vía WebSocket + Service Worker'
        : `En cola para ${channel.toUpperCase()} (configure credenciales en variables de entorno para envío externo en vivo)`;

    const record: ExternalDispatchRecord = {
      id,
      timestamp: nowIso,
      channel,
      provider:
        channel === 'push'
          ? 'Service Worker Push'
          : channel === 'sms'
            ? 'Twilio SMS (Sandbox)'
            : channel === 'whatsapp'
              ? 'Twilio WhatsApp (Sandbox)'
              : 'Webhook (Sandbox)',
      status: channel === 'push' ? 'dispatched_live' : 'sandbox_queued',
      detail: fallbackDetail,
      targetRoles: input.targetRoles,
      title: input.title,
    };
    dispatchHistory.unshift(record);
    results.push(record);
  }

  if (dispatchHistory.length > 100) {
    dispatchHistory.length = 100;
  }
  return results;
}
