import { createServer } from 'node:http';

export function createApp() {
  return createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/') {
      response.writeHead(302, { Location: '/health' });
      response.end();
      return;
    }

    response.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (request.method === 'GET' && request.url === '/health') {
      response.end(JSON.stringify({ status: 'ok' }));
      return;
    }

    response.statusCode = 404;
    response.end(JSON.stringify({ error: 'Not found' }));
  });
}
