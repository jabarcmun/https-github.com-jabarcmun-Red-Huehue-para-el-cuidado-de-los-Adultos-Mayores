import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

interface ClientSession {
  ws: WebSocket;
  circleId: string;
  roleId: number;
  displayName: string;
  uid: string;
}

export interface SignalingStats {
  connectedClients: number;
  activeCircles: number;
}

const sessions = new Set<ClientSession>();

export function getSignalingStats(): SignalingStats {
  const circles = new Set<string>();
  for (const s of sessions) {
    if (s.circleId) circles.add(s.circleId);
  }
  return {
    connectedClients: sessions.size,
    activeCircles: circles.size,
  };
}

function broadcastToCircle(circleId: string, payload: Record<string, unknown>, exclude?: ClientSession) {
  const raw = JSON.stringify(payload);
  for (const client of sessions) {
    if (
      client.circleId === circleId &&
      client !== exclude &&
      client.ws.readyState === WebSocket.OPEN
    ) {
      client.ws.send(raw);
    }
  }
}

function broadcastPresence(circleId: string) {
  const activeRoles: Array<{ roleId: number; displayName: string; uid: string }> = [];
  for (const client of sessions) {
    if (client.circleId === circleId && client.ws.readyState === WebSocket.OPEN) {
      activeRoles.push({
        roleId: client.roleId,
        displayName: client.displayName,
        uid: client.uid,
      });
    }
  }
  broadcastToCircle(circleId, { type: 'presence:update', activeRoles });
}

export function broadcastAlertEvent(circleId: string, alertPayload: Record<string, unknown>) {
  broadcastToCircle(circleId, {
    type: 'alert:broadcast',
    alert: alertPayload,
    sentAt: new Date().toISOString(),
  });
}

export function attachSignalingServer(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const session: ClientSession = {
      ws,
      circleId: '',
      roleId: 1,
      displayName: 'Usuario',
      uid: '',
    };
    sessions.add(session);

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString()) as Record<string, unknown>;
        const type = typeof msg.type === 'string' ? msg.type : '';

        if (type === 'join') {
          const prevCircle = session.circleId;
          session.circleId = typeof msg.circleId === 'string' ? msg.circleId.slice(0, 128) : '';
          session.roleId = typeof msg.roleId === 'number' ? msg.roleId : 1;
          session.displayName =
            typeof msg.displayName === 'string' ? msg.displayName.slice(0, 80) : 'Usuario';
          session.uid = typeof msg.uid === 'string' ? msg.uid.slice(0, 128) : '';
          if (prevCircle && prevCircle !== session.circleId) {
            broadcastPresence(prevCircle);
          }
          if (session.circleId) {
            broadcastPresence(session.circleId);
          }
          return;
        }

        if (!session.circleId) return;

        if (
          type === 'call:invite' ||
          type === 'call:accept' ||
          type === 'call:reject' ||
          type === 'call:hangup' ||
          type === 'webrtc:offer' ||
          type === 'webrtc:answer' ||
          type === 'webrtc:ice' ||
          type === 'alert:broadcast' ||
          type === 'chat:ping'
        ) {
          broadcastToCircle(
            session.circleId,
            {
              ...msg,
              fromRoleId: session.roleId,
              fromName: session.displayName,
              serverTimestamp: Date.now(),
            },
            session
          );
        }
      } catch {
        // Ignore malformed packets safely
      }
    });

    ws.on('close', () => {
      const circle = session.circleId;
      sessions.delete(session);
      if (circle) {
        broadcastPresence(circle);
      }
    });
  });

  return wss;
}
