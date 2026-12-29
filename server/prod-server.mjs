import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, players: clients.size }));
    return;
  }

  let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500);
      res.end('Server error — make sure you ran "npm run build" first.');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

// --- Real-Time Multiplayer WebSocket Server at /ws ---
const wss = new WebSocketServer({ noServer: true });
const clients = new Map();
let seq = 1;

server.on('upgrade', (req, socket, head) => {
  if (!req.url || !req.url.startsWith('/ws')) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

function broadcastToRoom(room, payload, excludeId) {
  const raw = JSON.stringify(payload);
  for (const c of clients.values()) {
    if (c.room === room && c.id !== excludeId && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(raw);
    }
  }
}

function sendToClient(id, payload) {
  const c = clients.get(id);
  if (c && c.ws.readyState === WebSocket.OPEN) {
    c.ws.send(JSON.stringify(payload));
  }
}

wss.on('connection', (ws) => {
  const id = `p_${seq++}_${Math.random().toString(36).slice(2, 6)}`;
  const defaultState = {
    id,
    name: `ฮีโร่ #${seq}`,
    room: 'TOWN1',
    x: 0,
    y: 0,
    z: 14,
    yaw: Math.PI,
    speed: 0,
    airborne: false,
    punchSeq: 0,
    comboStep: 1,
    dizzy: false,
    skateboard: false,
    carryingWallet: false,
    carryingKitten: false,
    hat: 'none',
    form: null,
    hasCape: false,
    hasGloves: false,
    hasTurbo: false,
    points: 100,
    reputation: 0,
    wanted: false,
  };

  const conn = { ws, id, room: 'TOWN1', state: defaultState };
  clients.set(id, conn);
  ws.send(JSON.stringify({ type: 'welcome', id }));

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString());
      const type = msg.type;

      if (type === 'join') {
        const oldRoom = conn.room;
        const nextRoom = String(msg.room ?? 'TOWN1').trim().toUpperCase().slice(0, 12) || 'TOWN1';
        const nextName = String(msg.name ?? conn.state.name).trim().slice(0, 16) || conn.state.name;
        if (oldRoom !== nextRoom) {
          broadcastToRoom(oldRoom, { type: 'player_left', id }, id);
        }
        conn.room = nextRoom;
        conn.state.room = nextRoom;
        conn.state.name = nextName;

        const peers = [];
        for (const other of clients.values()) {
          if (other.room === nextRoom && other.id !== id) peers.push(other.state);
        }
        ws.send(JSON.stringify({ type: 'room_snapshot', room: nextRoom, players: peers }));
        broadcastToRoom(nextRoom, { type: 'player_joined', player: conn.state }, id);
      } else if (type === 'state' && msg.state && typeof msg.state === 'object') {
        const s = msg.state;
        conn.state = {
          ...conn.state,
          x: Number(s.x ?? conn.state.x),
          y: Number(s.y ?? conn.state.y),
          z: Number(s.z ?? conn.state.z),
          yaw: Number(s.yaw ?? conn.state.yaw),
          speed: Number(s.speed ?? 0),
          airborne: Boolean(s.airborne),
          punchSeq: Number(s.punchSeq ?? conn.state.punchSeq),
          comboStep: Number(s.comboStep ?? 1),
          dizzy: Boolean(s.dizzy),
          skateboard: Boolean(s.skateboard),
          carryingWallet: Boolean(s.carryingWallet),
          carryingKitten: Boolean(s.carryingKitten),
          hat: String(s.hat ?? 'none'),
          form: s.form ? String(s.form) : null,
          hasCape: Boolean(s.hasCape),
          hasGloves: Boolean(s.hasGloves),
          hasTurbo: Boolean(s.hasTurbo),
          points: Number(s.points ?? conn.state.points),
          reputation: Number(s.reputation ?? conn.state.reputation),
          wanted: Boolean(s.wanted),
        };
        broadcastToRoom(conn.room, { type: 'player_state', player: conn.state }, id);
      } else if (type === 'punch_player') {
        const targetId = String(msg.targetId ?? '');
        if (!targetId || targetId === id) return;
        sendToClient(targetId, {
          type: 'got_punched',
          fromId: id,
          fromName: conn.state.name,
          fromX: conn.state.x,
          fromZ: conn.state.z,
          power: Number(msg.power ?? 1),
          comboStep: Number(msg.comboStep ?? 1),
          canSnatch: Boolean(msg.canSnatch),
        });
        broadcastToRoom(conn.room, {
          type: 'pvp_fx',
          attackerId: id,
          targetId,
          comboStep: Number(msg.comboStep ?? 1),
        });
      } else if (type === 'wallet_dropped') {
        broadcastToRoom(
          conn.room,
          {
            type: 'spawn_dropped_wallet',
            x: Number(msg.x ?? 0),
            z: Number(msg.z ?? 0),
            fromName: conn.state.name,
          },
          id
        );
      } else if (type === 'arrest_player') {
        const targetId = String(msg.targetId ?? '');
        if (!targetId || targetId === id) return;
        sendToClient(targetId, { type: 'got_arrested', byId: id, byName: conn.state.name });
        broadcastToRoom(conn.room, {
          type: 'room_notice',
          text: `👮 ${conn.state.name} จับกุมเพื่อนสายป่วนสำเร็จ! (+120 ⭐)`,
        });
      } else if (type === 'chat') {
        const text = String(msg.text ?? '').trim().slice(0, 60);
        if (!text) return;
        broadcastToRoom(conn.room, { type: 'player_chat', id, name: conn.state.name, text });
      } else if (type === 'boss_damage') {
        broadcastToRoom(
          conn.room,
          { type: 'coop_boss_damage', fromName: conn.state.name, damage: Number(msg.damage ?? 1) },
          id
        );
      }
    } catch {
      // Ignore malformed messages
    }
  });

  ws.on('close', () => {
    clients.delete(id);
    broadcastToRoom(conn.room, { type: 'player_left', id });
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`DeeJang Town production server running at http://0.0.0.0:${PORT}`);
});
