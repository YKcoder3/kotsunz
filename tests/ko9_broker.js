const aedes = require('aedes')(); const http = require('http'); const ws = require('websocket-stream');
const server = http.createServer(); ws.createServer({ server }, aedes.handle); server.listen(9001, () => console.log('broker 9001'));
