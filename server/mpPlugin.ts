import type { Plugin, ViteDevServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';

interface PlayerRoomState {
  id: string;
  name: string;
  room: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  airborne: boolean;
  punchSeq: number;
  comboStep: number;
  dizzy: boolean;
  skateboard: boolean;
  carryingWallet: boolean;
  carryingKitten: boolean;
  hat: string;
  form: string | null;
  hasCape: boolean;
  hasGloves: boolean;
  hasTurbo: boolean;
  points: number;
  reputation: number;
  wanted: boolean;
}

interface ClientConn {
  ws: WebSocket;
  id: string;
  room: string;
  state: PlayerRoomState;
}

export function multiplayerWsPlugin(): Plugin {
  return {
    name: 'deejang-multiplayer-ws',
    configureServer(server: ViteDevServer) {
      if (!server.httpServer) return;

      const wss = new WebSocketServer({ noServer: true });
      const clients = new Map<string, ClientConn>();
      let seq = 1;

      server.httpServer.on('upgrade', (req, socket, head) => {
        if (!req.url || !req.url.startsWith('/ws')) return;
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      });

      const broadcastToRoom = (room: string, payload: unknown, excludeId?: string) => {
        const raw = JSON.stringify(payload);
        for (const c of clients.values()) {
          if (c.room === room && c.id !== excludeId && c.ws.readyState === WebSocket.OPEN) {
            c.ws.send(raw);
          }
        }
      };

      const sendToClient = (id: string, payload: unknown) => {
        const c = clients.get(id);
        if (c && c.ws.readyState === WebSocket.OPEN) {
          c.ws.send(JSON.stringify(payload));
        }
      };

      wss.on('connection', (ws) => {
        const id = `p_${seq++}_${Math.random().toString(36).slice(2, 6)}`;
        const defaultState: PlayerRoomState = {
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

        const conn: ClientConn = { ws, id, room: 'TOWN1', state: defaultState };
        clients.set(id, conn);

        ws.send(JSON.stringify({ type: 'welcome', id }));

        ws.on('message', (data) => {
          try {
            const msg = JSON.parse(data.toString()) as Record<string, unknown>;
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

              // Send existing players in this room to newcomer
              const peers: PlayerRoomState[] = [];
              for (const other of clients.values()) {
                if (other.room === nextRoom && other.id !== id) {
                  peers.push(other.state);
                }
              }
              ws.send(JSON.stringify({ type: 'room_snapshot', room: nextRoom, players: peers }));
              broadcastToRoom(nextRoom, { type: 'player_joined', player: conn.state }, id);
            } else if (type === 'state' && msg.state && typeof msg.state === 'object') {
              const s = msg.state as Partial<PlayerRoomState>;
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
              sendToClient(targetId, {
                type: 'got_arrested',
                byId: id,
                byName: conn.state.name,
              });
              broadcastToRoom(conn.room, {
                type: 'room_notice',
                text: `👮 ${conn.state.name} จับกุมเพื่อนสายป่วนสำเร็จ! (+120 ⭐)`,
              });
            } else if (type === 'chat') {
              const text = String(msg.text ?? '').trim().slice(0, 60);
              if (!text) return;
              broadcastToRoom(conn.room, {
                type: 'player_chat',
                id,
                name: conn.state.name,
                text,
              });
            } else if (type === 'boss_damage') {
              broadcastToRoom(
                conn.room,
                {
                  type: 'coop_boss_damage',
                  fromName: conn.state.name,
                  damage: Number(msg.damage ?? 1),
                },
                id
              );
            }
          } catch {
            // Ignore malformed JSON frames
          }
        });

        ws.on('close', () => {
          clients.delete(id);
          broadcastToRoom(conn.room, { type: 'player_left', id });
        });
      });

      console.log('  ➜  Multiplayer WebSocket ready at ws://localhost:5173/ws');
    },
  };
}
