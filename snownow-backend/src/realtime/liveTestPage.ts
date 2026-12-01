import type { Request, Response } from 'express';

/**
 * Pàgina de PROVA del temps real (mòdul 1). No és per a l'usuari final.
 * Obre http://localhost:5000/proves/pistes-en-directe, tria una estació i fes un PATCH:
 * el canvi apareix aquí al moment, enviat pel Change Stream a través del WebSocket.
 */
export function liveTestPage(_req: Request, res: Response) {
  res.type('html').send(`<!doctype html>
<html lang="ca">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prova · Pistes en directe</title>
<style>
  body { font: 15px/1.4 system-ui, sans-serif; margin: 0; padding: 16px; background: #f4f6f9; color: #14202e; }
  h1 { font-size: 20px; margin: 0 0 12px; }
  .bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
  select, button { font: inherit; padding: 6px 10px; border-radius: 8px; border: 1px solid #c9d1db; background: #fff; }
  .state { font-weight: 600; }
  .on { color: #1f9d55; } .off { color: #d62f2f; }
  ul { list-style: none; padding: 0; margin: 0; }
  li { background: #fff; border-radius: 10px; padding: 10px 12px; margin-bottom: 8px; border-left: 5px solid #1d5fd1; animation: flash 1.2s; }
  li small { color: #5d6b7a; }
  @keyframes flash { from { background: #fff3c4; } }
  .empty { color: #5d6b7a; }
</style>
</head>
<body>
<h1>📡 Pistes en directe (prova del Change Stream)</h1>
<div class="bar">
  <select id="resort"><option value="">Totes les estacions</option></select>
  <span class="state off" id="state">● Desconnectat</span>
</div>
<p class="empty" id="empty">Esperant canvis... Fes un PATCH a /api/slopes/:id i apareixerà aquí.</p>
<ul id="log"></ul>
<script>
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let socket;

  fetch('/api/resorts/search?limit=100').then((r) => r.json()).then((body) => {
    for (const r of body.data || []) $('resort').add(new Option(r.name, r._id));
  });

  function connect() {
    if (socket) socket.close();
    const resortId = $('resort').value;
    const url = location.origin.replace(/^http/, 'ws') + '/ws/slopes' + (resortId ? '?resortId=' + resortId : '');
    const current = new WebSocket(url);
    socket = current;
    socket.onopen = () => { $('state').textContent = '● En directe'; $('state').className = 'state on'; };
    socket.onclose = () => { if (socket !== current) return; $('state').textContent = '● Desconnectat'; $('state').className = 'state off'; };
    socket.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type !== 'slope.updated') return;
      const d = msg.data;
      const what = d.type === 'lift' ? '🚡 Remuntador' : '⛷️ Pista ' + (d.difficulty || '');
      const extra = d.type === 'lift' ? ' · espera ' + (d.waitMinutes ?? 0) + ' min' : '';
      const li = document.createElement('li');
      li.innerHTML = '<b>' + esc(d.name) + '</b> — <span class="' + (d.status === 'open' ? 'on' : 'off') + '">' +
        (d.status === 'open' ? 'Oberta' : 'Tancada') + '</span>' + extra +
        '<br><small>' + what + ' · ' + new Date().toLocaleTimeString() + ' · _id ' + d._id + '</small>';
      $('log').prepend(li);
      $('empty').hidden = true;
      while ($('log').children.length > 50) $('log').lastChild.remove();
    };
  }
  $('resort').onchange = connect;
  connect();
</script>
</body>
</html>`);
}
