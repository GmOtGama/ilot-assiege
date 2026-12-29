const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const PORT = process.env.PORT || 3000;

app.use(express.static(__dirname));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'ilot-assiege-multiplayer' }));

const rooms = new Map();
function roomPlayers(roomId) {
  if (!rooms.has(roomId)) rooms.set(roomId, new Map());
  return rooms.get(roomId);
}
function publicPlayer(p) {
  return { id: p.id, name: p.name, x: p.x, y: p.y, face: p.face };
}

io.on('connection', socket => {
  socket.on('room:join', data => {
    const roomId = String(data?.roomId || 'ilot-public').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'ilot-public';
    const room = roomPlayers(roomId);
    socket.data.roomId = roomId;
    const player = {
      id: socket.id,
      name: String(data?.name || 'Joueur').replace(/[<>]/g, '').slice(0, 20),
      x: 18, y: 18, face: 1
    };
    room.set(socket.id, player);
    socket.join(roomId);
    socket.emit('players:update', [...room.values()].map(publicPlayer));
    socket.to(roomId).emit('player:joined', publicPlayer(player));
  });

  socket.on('player:move', data => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    const player = room?.get(socket.id);
    if (!player) return;
    const x = Number(data?.x), y = Number(data?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    player.x = Math.max(0.3, Math.min(35.7, x));
    player.y = Math.max(0.3, Math.min(35.7, y));
    player.face = data?.face === -1 ? -1 : 1;
    socket.to(roomId).emit('players:update', [...room.values()].map(publicPlayer));
  });

  socket.on('disconnect', () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    room?.delete(socket.id);
    socket.to(roomId).emit('player:left', socket.id);
    if (room && room.size === 0) rooms.delete(roomId);
  });
});

server.listen(PORT, () => console.log(`Îlot assiégé prêt sur le port ${PORT}`));
