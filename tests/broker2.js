// テスト用：2つ目の正常なサーバー（9002）と、つながるのに返事をしないサーバー（9003）
const aedes = require('aedes')(); const http = require('http'); const ws = require('ws');
const s1 = http.createServer(); const w1 = new ws.WebSocketServer({ server: s1, path: '/mqtt' });
w1.on('connection', sock => aedes.handle(ws.createWebSocketStream(sock))); s1.listen(9002, '127.0.0.1');
const s2 = http.createServer(); const w2 = new ws.WebSocketServer({ server: s2, path: '/mqtt' });
w2.on('connection', sock => { /* 何も返さない */ }); s2.listen(9003, '127.0.0.1');
console.log('9002 ok, 9003 hang');
