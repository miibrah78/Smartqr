import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { Types } from 'mongoose';
import { env } from './config/env';
import { verifyToken } from './middleware/auth';
import { Booking } from './models';
import { isTrackingTokenShape } from './utils/ids';

let io: Server | null = null;

export const doctorRoom = (doctorId: string | Types.ObjectId): string => `doctor:${String(doctorId)}`;
export const publicRoom = (sessionId: string | Types.ObjectId): string => `session:${String(sessionId)}:public`;

/**
 * Rooms:
 *  - doctor:<doctorId>            : authenticated doctor (JWT in handshake). Gets "queue:changed" and refetches private data over REST.
 *  - session:<sessionId>:public   : patients with a valid tracking token. Only receives non-personal data.
 */
export function initSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: { origin: env.frontendUrls, methods: ['GET', 'POST'] },
    transports: ['websocket', 'polling'],
    pingInterval: 20000,
    pingTimeout: 20000,
    maxHttpBufferSize: 1e5,
  });

  io.on('connection', (socket: Socket) => {
    // Doctor: authenticate with the same JWT used for REST.
    const token = socket.handshake.auth?.token;
    if (typeof token === 'string' && token) {
      try {
        const payload = verifyToken(token);
        socket.join(doctorRoom(payload.sub));
        socket.data.doctorId = payload.sub;
        socket.emit('auth:ok');
      } catch {
        socket.emit('auth:error', 'Session expired');
      }
    }

    // Patient: join the public room of the session that their secret tracking token belongs to.
    socket.on('track:join', async (trackingToken: unknown, ack?: (res: { ok: boolean }) => void) => {
      try {
        if (typeof trackingToken !== 'string' || !isTrackingTokenShape(trackingToken)) {
          ack?.({ ok: false });
          return;
        }
        const booking = await Booking.findOne({ secureTrackingToken: trackingToken }).select('queueSessionId').lean();
        if (!booking) {
          ack?.({ ok: false });
          return;
        }
        socket.join(publicRoom(booking.queueSessionId));
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false });
      }
    });
  });

  return io;
}

export interface PublicQueuePayload {
  currentToken: number;
  queueStatus: string;
  waitingPatients: number;
  updatedAt: string;
}

/** Notifies the doctor's dashboards and every patient tracking page of that session. No private data is sent. */
export function emitQueueUpdate(
  sessionId: Types.ObjectId | string,
  doctorId: Types.ObjectId | string,
  payload: Omit<PublicQueuePayload, 'updatedAt'>
): void {
  if (!io) return;
  const updatedAt = new Date().toISOString();
  io.to(publicRoom(sessionId)).emit('queue:update', { ...payload, updatedAt });
  io.to(doctorRoom(doctorId)).emit('queue:changed', { sessionId: String(sessionId), updatedAt });
}
