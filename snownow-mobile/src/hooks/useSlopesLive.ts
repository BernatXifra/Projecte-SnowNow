import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { getSlopes, parseSlopeMessage, SlopeOrLift, slopesSocketUrl } from '../api/slopes';

const MAX_RETRY_MS = 30_000;

// Carrega les pistes d'una estació i les manté al dia amb el WebSocket del backend.
// - unavailable: el backend encara no té aquest mòdul (404), i llavors no s'obre el WebSocket
// - live: hi ha connexió en directe ara mateix
export function useSlopesLive(resortId?: string) {
  const [items, setItems] = useState<SlopeOrLift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [live, setLive] = useState(false);

  const load = useCallback(async () => {
    if (!resortId) return;
    try {
      setItems(await getSlopes(resortId));
      setError(null);
      setUnavailable(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setUnavailable(true);
      else setError(e instanceof Error ? e.message : String(e));
    }
  }, [resortId]);

  useEffect(() => {
    if (!resortId) return;
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load, resortId]);

  useEffect(() => {
    if (!resortId || unavailable) return;

    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let stopped = false;

    const connect = () => {
      socket = new WebSocket(slopesSocketUrl());
      socket.onopen = () => {
        attempts = 0;
        setLive(true);
        load(); // per no perdre els canvis fets mentre estàvem desconnectats
      };
      socket.onmessage = (event) => {
        const item = parseSlopeMessage(event.data);
        if (!item || item.resortId !== resortId) return;
        setItems((current) =>
          current.some((i) => i._id === item._id)
            ? current.map((i) => (i._id === item._id ? item : i))
            : [...current, item]
        );
      };
      // Si es talla, es torna a connectar esperant cada cop més (2 s, 4 s, 8 s... fins a 30 s)
      socket.onclose = () => {
        setLive(false);
        if (stopped) return;
        attempts += 1;
        retryTimer = setTimeout(connect, Math.min(MAX_RETRY_MS, 1000 * 2 ** attempts));
      };
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      socket?.close();
      setLive(false);
    };
  }, [resortId, unavailable, load]);

  return { items, loading, error, unavailable, live, refresh: load };
}
