import type { ClientMsg, ServerMsg } from '@lr/shared';

/**
 * A resilient WebSocket: reconnects with backoff, re-identifies with the
 * guest token, and hands every server message to a single listener.
 */

/** `?profile=2` gives a tab its own guest identity, handy for local testing. */
const profile = new URLSearchParams(location.search).get('profile');
const TOKEN_KEY = `lr.token${profile ? `.${profile}` : ''}`;

function wsUrl() {
  const explicit = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (explicit) return explicit.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws';
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

export class Connection {
  private ws: WebSocket | null = null;
  private attempts = 0;
  private stopped = false;
  private ready = false;
  private outbox: ClientMsg[] = [];

  constructor(
    private onMessage: (msg: ServerMsg) => void,
    private onStatus: (connected: boolean) => void,
  ) {}

  get token() {
    return localStorage.getItem(TOKEN_KEY) ?? undefined;
  }

  saveToken(token: string) {
    localStorage.setItem(TOKEN_KEY, token);
  }

  start() {
    this.stopped = false;
    this.open();
  }

  stop() {
    this.stopped = true;
    this.ws?.close();
  }

  private open() {
    const ws = new WebSocket(wsUrl());
    this.ws = ws;
    ws.onopen = () => {
      this.attempts = 0;
      ws.send(JSON.stringify({ t: 'hello', token: this.token } satisfies ClientMsg));
    };
    ws.onmessage = (e) => {
      let msg: ServerMsg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (msg.t === 'welcome') {
        this.saveToken(msg.user.token);
        this.ready = true;
        this.onStatus(true);
        this.onMessage(msg);
        const pending = this.outbox.splice(0);
        pending.forEach((m) => this.send(m));
        return;
      }
      if (msg.t === 'kicked') this.stopped = true;
      this.onMessage(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ready = false;
      this.onStatus(false);
      if (this.stopped) return;
      const delay = Math.min(5000, 400 * 2 ** this.attempts++) + Math.random() * 300;
      setTimeout(() => !this.stopped && this.open(), delay);
    };
  }

  /** Movement is fire-and-forget; anything else waits for a connection. */
  send(msg: ClientMsg) {
    if (this.ready && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else if (msg.t !== 'move' && msg.t !== 'interact') {
      this.outbox.push(msg);
    }
  }
}
