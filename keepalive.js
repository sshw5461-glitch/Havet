const http = require('http');

const server = http.createServer((req, res) => {
  res.writeHead(200);
  res.end('البوت شغال ✅');
});

server.listen(3000, () => {
  console.log('✅ Keep-alive server شغال على port 3000');
});
