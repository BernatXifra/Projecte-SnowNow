import type { Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { SlopeAndLift } from '../models/SlopeAndLift.js';

/**
 * MÒDUL 1 · Temps real amb CHANGE STREAMS + WebSocket
 *
 *   MongoDB (replica set)  --change stream-->  aquest servidor  --WebSocket-->  mòbils
 *
 * - Adreça: ws://<IP>:5000/ws/slopes   (opcional: ?resortId=... per rebre només una estació)
 * - Missatge: { "type": "slope.updated", "data": <document sencer de slopes_and_lifts> }
 *
 * Contracte de l'app: snownow-mobile/docs/suposicions-api.md (punt 12).
 * L'app no ha de preguntar cada X segons (polling): MongoDB avisa quan hi ha canvis.
 */

const WS_PATH = '/ws/slopes';
const HEARTBEAT_MS = 30_000;
const RETRY_MS = 5_000;
const resortIdPattern = /^[0-9a-f]{24}$/;

interface LiveClient extends WebSocket {
  isAlive?: boolean;
  resortId?: string; // si el client només vol una estació
}

export function startSlopesLive(server: Server) {
  const wss = new WebSocketServer({ server, path: WS_PATH });

  wss.on('connection', (ws: LiveClient, req) => {
    const resortId = new URL(req.url ?? '', 'http://localhost').searchParams.get('resortId')?.toLowerCase();
    if (resortId && resortIdPattern.test(resortId)) ws.resortId = resortId;
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('error', () => ws.terminate());
    ws.send(JSON.stringify({ type: 'hello', data: { resortId: ws.resortId ?? null } }));
    console.log(` 📡 Client connectat al temps real (${wss.clients.size} connectats)`);
  });

  // Tanca les connexions mortes (mòbils que han perdut la xarxa sense avisar)
  const heartbeat = setInterval(() => {
    for (const client of wss.clients as Set<LiveClient>) {
      if (!client.isAlive) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, HEARTBEAT_MS);
  wss.on('close', () => clearInterval(heartbeat));

  function broadcast(doc: { resortId?: string } & Record<string, unknown>) {
    const message = JSON.stringify({ type: 'slope.updated', data: doc });
    for (const client of wss.clients as Set<LiveClient>) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (client.resortId && client.resortId !== doc.resortId) continue;
      client.send(message);
    }
  }

  // CHANGE STREAM sobre slopes_and_lifts.
  // fullDocument: 'updateLookup' → en cada update, MongoDB ens dona el document SENCER
  // (no només els camps canviats), que és el que l'app espera rebre.
  let resumeToken: unknown;
  let stream: ReturnType<typeof SlopeAndLift.watch> | undefined;

  function watch() {
    stream = SlopeAndLift.watch(
      [{ $match: { operationType: { $in: ['insert', 'update', 'replace'] } } }],
      { fullDocument: 'updateLookup', ...(resumeToken ? { resumeAfter: resumeToken } : {}) }
    );

    stream.on('change', (change: { _id: unknown; fullDocument?: Record<string, unknown> }) => {
      resumeToken = change._id; // per continuar on érem si la connexió es talla
      if (!change.fullDocument) return;
      const { __v, ...doc } = change.fullDocument;
      broadcast(doc as { resortId?: string });
    });

    stream.on('error', (error: Error) => {
      console.error(` ⚠️  Change Stream aturat: ${error.message}`);
      if (/replica set|replSet|\$changeStream/i.test(error.message)) {
        console.error('    Els Change Streams necessiten un replica set (Atlas ja ho és; el Docker local cal configurar-lo).');
      }
      stream?.close().catch(() => undefined);
      setTimeout(watch, RETRY_MS); // torna a escoltar des de l'últim canvi rebut
    });
  }

  watch();
  console.log(` 📡 Temps real actiu: ws://localhost:${(server.address() as { port?: number } | null)?.port ?? ''}${WS_PATH}`);

  return {
    close: async () => {
      clearInterval(heartbeat);
      await stream?.close();
      wss.close();
    },
  };
}
