import { io, Socket } from 'socket.io-client';

const URL = (process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

/** Creates a socket that reconnects forever. Callers re-sync their data on every 'connect'. */
export function createSocket(token?: string | null): Socket {
  return io(URL, {
    transports: ['websocket', 'polling'],
    auth: token ? { token } : {},
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });
}
