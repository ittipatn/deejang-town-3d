import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '1112D';
const EPOCH_FILE = path.resolve(__dirname, '.reset-epoch');
let serverResetEpoch = 0;
try {
  if (fs.existsSync(EPOCH_FILE)) {
    serverResetEpoch = Number(fs.readFileSync(EPOCH_FILE, 'utf8').trim()) || 0;
  }
} catch {
  // ignore
}
function persistResetEpoch(epoch) {
  try {
    fs.writeFileSync(EPOCH_FILE, String(epoch), 'utf8');
  } catch {
    // ignore
  }
}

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

const BOSS_TYPES = ['bandit', 'snake', 'spider', 'bear', 'mech', 'dragon', 'yeti', 'shark', 'phantom'];
const POWERUP_TYPES = ['speed', 'thunder', 'shield', 'magnet', 'fever'];
const POWERUP_SPOTS = [
  [0, 10],
  [14, -14],
  [-14, 14],
  [36, -24],
  [-36, 24],
  [0, 86],
  [86, 0],
  [-86, 0],
  [0, -86],
  [62, 62],
  [-62, 62],
  [62, -62],
  [-62, -62],
];

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, players: clients.size }));
    return;
  }

  if (urlPath === '/api/admin/reset-room' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 8192) req.destroy();
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        if (String(parsed.password ?? '') !== ADMIN_PASSWORD) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'รหัสผ่าน Admin ไม่ถูกต้อง!' }));
          return;
        }
        const result = resetEntireServer();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, ...result }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'ข้อมูลคำขอไม่ถูกต้อง' }));
      }
    });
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

// --- Real-Time Multiplayer + Co-op Boss WebSocket Server at /ws ---
const wss = new WebSocketServer({ noServer: true });
const clients = new Map();
const roomBosses = new Map();
const roomNextBossLevel = new Map();
const roomPowerUps = new Map();
let seq = 1;
let bossSeq = 1;
let puSeq = 1;

function ensureRoomPowerUps(room) {
  let list = roomPowerUps.get(room);
  if (!list) {
    list = [];
    roomPowerUps.set(room, list);
  }
  while (list.length < 3) {
    const free = POWERUP_SPOTS.filter(([sx, sz]) => !list.some((p) => Math.hypot(p.x - sx, p.z - sz) < 5));
    const pick = (free.length > 0 ? free : POWERUP_SPOTS)[Math.floor(Math.random() * (free.length > 0 ? free.length : POWERUP_SPOTS.length))];
    list.push({
      id: `pu_${puSeq++}`,
      type: POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)],
      x: pick[0],
      z: pick[1],
    });
  }
  return list;
}

function resetEntireServer() {
  serverResetEpoch = Date.now();
  persistResetEpoch(serverResetEpoch);
  roomBosses.clear();
  roomNextBossLevel.clear();
  roomPowerUps.clear();

  const roomsSeen = new Set();
  let affectedPlayers = 0;
  for (const c of clients.values()) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;
    affectedPlayers += 1;
    roomsSeen.add(c.room);
    c.state.points = 50;
    c.state.reputation = 0;
    c.state.wanted = false;
    c.state.hp = 5;
    c.state.drivingCar = false;
    c.state.hat = 'none';
    c.state.form = null;
    c.state.hasCape = false;
    c.state.hasGloves = false;
    c.state.hasTurbo = false;
    c.state.skateboard = false;
    c.state.appearance = {
      gender: 'boy',
      hairStyle: 'spiky',
      hairColor: 0x3b2314,
      shirtColor: 0x38bdf8,
    };
    c.state.skillLevels = { power: 0, speed: 0, fever: 0, fortune: 0, pet_attack: 0, max_hearts: 0 };
  }

  for (const r of roomsSeen) {
    const freshPowerUps = ensureRoomPowerUps(r);
    broadcastToRoom(r, {
      type: 'server_reset',
      resetEpoch: serverResetEpoch,
      powerUps: freshPowerUps,
    });
  }
  return { affectedPlayers, resetEpoch: serverResetEpoch, roomsReset: roomsSeen.size };
}

server.on('upgrade', (req, socket, head) => {
  if (!req.url || !req.url.startsWith('/ws')) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

function getRoomClients(room) {
  const list = [];
  for (const c of clients.values()) {
    if (c.room === room && c.ws.readyState === WebSocket.OPEN) list.push(c);
  }
  return list;
}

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

function serializeBoss(b) {
  return {
    bossId: b.bossId,
    bossType: b.bossType,
    level: b.level,
    hp: b.hp,
    maxHp: b.maxHp,
    rewardBase: b.rewardBase,
    knockedOut: b.knockedOut,
    hostId: b.hostId,
    x: b.x,
    y: b.y,
    z: b.z,
    yaw: b.yaw,
    lifeTimer: b.lifeTimer,
    attackPhase: b.attackPhase,
    attackX: b.attackX,
    attackZ: b.attackZ,
    attackAngle: b.attackAngle,
    attackProgress: b.attackProgress,
  };
}

function reassignHostIfNeeded(room, leavingId) {
  const boss = roomBosses.get(room);
  if (!boss) return;
  const remaining = getRoomClients(room).filter((c) => c.id !== leavingId);
  if (remaining.length === 0) {
    roomBosses.delete(room);
    return;
  }
  if (boss.hostId === leavingId) {
    boss.hostId = remaining[0].id;
    broadcastToRoom(room, { type: 'room_boss_host', bossId: boss.bossId, hostId: boss.hostId });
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
    hp: 5,
    drivingCar: false,
    carColor: 0x38bdf8,
  };

  const conn = { ws, id, room: 'TOWN1', state: defaultState };
  clients.set(id, conn);
  ws.send(JSON.stringify({ type: 'welcome', id, resetEpoch: serverResetEpoch }));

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
          reassignHostIfNeeded(oldRoom, id);
        }
        conn.room = nextRoom;
        conn.state.room = nextRoom;
        conn.state.name = nextName;

        const peers = [];
        for (const other of clients.values()) {
          if (other.room === nextRoom && other.id !== id) peers.push(other.state);
        }
        const activeBoss = roomBosses.get(nextRoom);
        const powerUps = ensureRoomPowerUps(nextRoom);
        ws.send(
          JSON.stringify({
            type: 'room_snapshot',
            room: nextRoom,
            players: peers,
            activeBoss: activeBoss ? serializeBoss(activeBoss) : null,
            nextBossLevel: roomNextBossLevel.get(nextRoom) ?? 1,
            powerUps,
            resetEpoch: serverResetEpoch,
          })
        );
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
          hp: Number(s.hp ?? conn.state.hp),
          drivingCar: Boolean(s.drivingCar),
          carColor: Number(s.carColor ?? 0x38bdf8),
          appearance: s.appearance ?? conn.state.appearance,
          skillLevels: s.skillLevels ?? conn.state.skillLevels,
        };
        broadcastToRoom(conn.room, { type: 'player_state', player: conn.state }, id);
      } else if (type === 'spawn_room_boss') {
        if (roomBosses.has(conn.room)) return;
        const requestedLv = Number(msg.level ?? 1);
        const level = Math.max(roomNextBossLevel.get(conn.room) ?? 1, Math.max(1, requestedLv));
        roomNextBossLevel.set(conn.room, level);
        const roomPlayers = Math.max(1, getRoomClients(conn.room).length);
        const bossType = BOSS_TYPES[(level - 1) % BOSS_TYPES.length];
        const maxHp = Math.round((30 + level * 15) * (1 + (roomPlayers - 1) * 0.65));
        const rewardBase = 230 + level * 95;
        const bossSpawns = [
          [0, -14],
          [-12, 84],
          [86, 0],
          [0, -84],
          [-84, 4],
        ];
        const [bx, bz] = bossSpawns[Math.floor(Math.random() * bossSpawns.length)];
        const boss = {
          bossId: `boss_${bossSeq++}`,
          bossType,
          level,
          hp: maxHp,
          maxHp,
          rewardBase,
          knockedOut: false,
          hostId: id,
          x: bx,
          y: 0,
          z: bz,
          yaw: 0,
          lifeTimer: 90,
          attackPhase: 'idle',
          attackX: bx,
          attackZ: bz,
          attackAngle: 0,
          attackProgress: 0,
          damageMap: {},
        };
        roomBosses.set(conn.room, boss);
        broadcastToRoom(conn.room, {
          type: 'room_boss_spawned',
          boss: serializeBoss(boss),
          playerCount: roomPlayers,
        });
      } else if (type === 'boss_sync') {
        const boss = roomBosses.get(conn.room);
        if (!boss || boss.hostId !== id) return;
        boss.x = Number(msg.x ?? boss.x);
        boss.y = Number(msg.y ?? boss.y);
        boss.z = Number(msg.z ?? boss.z);
        boss.yaw = Number(msg.yaw ?? boss.yaw);
        boss.lifeTimer = Number(msg.lifeTimer ?? boss.lifeTimer);
        boss.attackPhase = String(msg.attackPhase ?? 'idle');
        boss.attackX = Number(msg.attackX ?? boss.x);
        boss.attackZ = Number(msg.attackZ ?? boss.z);
        boss.attackAngle = Number(msg.attackAngle ?? boss.yaw);
        boss.attackProgress = Number(msg.attackProgress ?? 0);
        broadcastToRoom(
          conn.room,
          { type: 'room_boss_sync', boss: serializeBoss(boss), hazards: msg.hazards ?? null },
          id
        );
      } else if (type === 'boss_hit') {
        const boss = roomBosses.get(conn.room);
        if (!boss || boss.knockedOut) return;
        const dmg = Math.max(1, Math.min(80, Number(msg.damage ?? 1)));
        boss.hp = Math.max(0, boss.hp - dmg);
        const entry = boss.damageMap[id] ?? { name: conn.state.name, dmg: 0 };
        entry.name = conn.state.name;
        entry.dmg += dmg;
        boss.damageMap[id] = entry;

        broadcastToRoom(conn.room, {
          type: 'room_boss_hp',
          bossId: boss.bossId,
          hp: boss.hp,
          maxHp: boss.maxHp,
          fromId: id,
          fromName: conn.state.name,
          damage: dmg,
          comboStep: Number(msg.comboStep ?? 1),
        });

        if (boss.hp <= 0) {
          boss.knockedOut = true;
          broadcastToRoom(conn.room, {
            type: 'room_boss_ko',
            bossId: boss.bossId,
            bossType: boss.bossType,
            level: boss.level,
          });
        }
      } else if (type === 'boss_arrest') {
        const boss = roomBosses.get(conn.room);
        if (!boss || !boss.knockedOut) return;
        let mvpName = conn.state.name;
        let mvpDmg = 0;
        for (const rec of Object.values(boss.damageMap)) {
          if (rec.dmg > mvpDmg) {
            mvpDmg = rec.dmg;
            mvpName = rec.name;
          }
        }
        const nextLevel = boss.level + 1;
        roomNextBossLevel.set(conn.room, nextLevel);
        roomBosses.delete(conn.room);
        broadcastToRoom(conn.room, {
          type: 'room_boss_defeated',
          bossId: boss.bossId,
          bossType: boss.bossType,
          level: boss.level,
          rewardBase: boss.rewardBase,
          arrestedBy: conn.state.name,
          mvpName,
          mvpDmg,
          nextBossLevel: nextLevel,
        });
      } else if (type === 'boss_despawn') {
        const boss = roomBosses.get(conn.room);
        if (!boss || boss.hostId !== id) return;
        roomBosses.delete(conn.room);
        broadcastToRoom(conn.room, { type: 'room_boss_despawned', bossId: boss.bossId, level: boss.level });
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
          text: `👮 ${conn.state.name} จับกุมเพื่อนสายป่วนสำเร็จ! (+75 ⭐)`,
        });
      } else if (type === 'claim_powerup') {
        const puId = String(msg.id ?? '');
        const list = ensureRoomPowerUps(conn.room);
        const idx = list.findIndex((p) => p.id === puId);
        if (idx < 0) return;
        const [claimed] = list.splice(idx, 1);
        broadcastToRoom(conn.room, {
          type: 'room_powerup_claimed',
          id: claimed.id,
          powerType: claimed.type,
          byId: id,
          byName: conn.state.name,
        });
        const targetRoom = conn.room;
        setTimeout(() => {
          if (getRoomClients(targetRoom).length === 0) return;
          const cur = roomPowerUps.get(targetRoom);
          if (!cur || cur.length >= 3) return;
          const free = POWERUP_SPOTS.filter(([sx, sz]) => !cur.some((p) => Math.hypot(p.x - sx, p.z - sz) < 5));
          const pick = (free.length > 0 ? free : POWERUP_SPOTS)[Math.floor(Math.random() * (free.length > 0 ? free.length : POWERUP_SPOTS.length))];
          const added = {
            id: `pu_${puSeq++}`,
            type: POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)],
            x: pick[0],
            z: pick[1],
          };
          cur.push(added);
          broadcastToRoom(targetRoom, { type: 'room_powerup_spawned', powerUp: added });
        }, 18000);
      } else if (type === 'chat') {
        const text = String(msg.text ?? '').trim().slice(0, 60);
        if (!text) return;
        broadcastToRoom(conn.room, { type: 'player_chat', id, name: conn.state.name, text });
      }
    } catch {
      // Ignore malformed messages
    }
  });

  ws.on('close', () => {
    clients.delete(id);
    broadcastToRoom(conn.room, { type: 'player_left', id });
    reassignHostIfNeeded(conn.room, id);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`DeeJang Town production server running at http://0.0.0.0:${PORT}`);
});
