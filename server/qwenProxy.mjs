import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import {
  QWEN_REALTIME_MODELS,
  assertQwenProxyConfig,
  buildDashScopeRealtimeUrl,
  isAllowedRealtimeModel,
} from './qwenProxyConfig.mjs';

loadLocalEnv();
assertQwenProxyConfig(process.env);

const port = Number(process.env.QWEN_PROXY_PORT || 8787);

const server = http.createServer((request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (request.url === '/health') {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ ok: true, provider: 'dashscope-qwen-omni' }));
    return;
  }

  if (request.url === '/config') {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ realtimeModels: QWEN_REALTIME_MODELS }));
    return;
  }

  response.writeHead(404, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ error: 'not_found' }));
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host}`);

  if (url.pathname !== '/qwen/realtime') {
    socket.destroy();
    return;
  }

  const model = url.searchParams.get('model') ?? 'qwen3.5-omni-plus-realtime';
  if (!isAllowedRealtimeModel(model)) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\nUnsupported realtime Qwen model');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (client) => {
    proxyRealtimeSocket(client, model);
  });
});

server.listen(port, () => {
  console.log(`Qwen realtime proxy listening on http://127.0.0.1:${port}`);
});

function proxyRealtimeSocket(client, model) {
  const target = new WebSocket(buildDashScopeRealtimeUrl(model), {
    headers: {
      Authorization: `Bearer ${process.env.DASHSCOPE_API_KEY}`,
    },
  });

  const pendingMessages = [];

  target.on('open', () => {
    while (pendingMessages.length > 0) {
      target.send(pendingMessages.shift());
    }
  });

  target.on('message', (message) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message.toString());
    }
  });

  target.on('error', (error) => {
    sendJson(client, {
      type: 'error',
      error: { message: error.message },
    });
  });

  target.on('close', (code, reason) => {
    if (client.readyState === WebSocket.OPEN) {
      client.close(code, reason);
    }
  });

  client.on('message', (message) => {
    if (target.readyState === WebSocket.OPEN) {
      target.send(message.toString());
      return;
    }

    pendingMessages.push(message.toString());
  });

  client.on('close', () => {
    if (target.readyState === WebSocket.OPEN || target.readyState === WebSocket.CONNECTING) {
      target.close();
    }
  });
}

function sendJson(socket, payload) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function loadLocalEnv() {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) {
    return;
  }

  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim().replace(/^"|"$/g, '');
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}
