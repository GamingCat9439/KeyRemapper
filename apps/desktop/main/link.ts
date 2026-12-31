import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createConnection, Socket } from "node:net";
import type { Status } from "../model";
export class Link {
  private sock?: Socket;
  private serial = 0;
  private pending = new Map<
    number,
    { ok: (v: any) => void; bad: (e: Error) => void }
  >();
  private buffer: Buffer = Buffer.alloc(0);
  closed = false;
  constructor(
    private exe: string,
    private event: (s: Status | null) => void,
    private ready: () => Promise<void>,
  ) {}
  start() {
    if (this.closed) return;
    const token = randomBytes(16).toString("hex");
    const proc = spawn(this.exe, [token, String(process.pid)], {
      windowsHide: true,
      stdio: "ignore",
    });
    let ended = false,
      connected = false;
    const end = () => {
      if (ended) return;
      ended = true;
      this.sock?.destroy();
      this.sock = undefined;
      this.buffer = Buffer.alloc(0);
      for (const p of this.pending.values()) p.bad(Error("Engine offline"));
      this.pending.clear();
      this.event(null);
      if (!this.closed) setTimeout(() => this.start(), 2000);
    };
    proc.once("error", end);
    proc.once("exit", end);
    const connect = () => {
      if (ended || this.closed) return;
      const s = createConnection("\\\\.\\pipe\\KeyRemapper-" + token);
      s.on("error", () => {});
      s.on("close", () => {
        if (!ended && !connected) setTimeout(connect, 110);
        else if (!ended) end();
      });
      s.once("connect", async () => {
        if (ended || this.closed) {
          s.destroy();
          return;
        }
        connected = true;
        this.sock = s;
        s.on("data", (chunk) => {
          try {
            this.buffer = Buffer.concat([this.buffer, chunk as Buffer]);
            while (this.buffer.length >= 4) {
              const len = this.buffer.readUInt32LE();
              if (!len || len > 1048576) throw Error();
              if (this.buffer.length < 4 + len) return;
              const m = JSON.parse(this.buffer.subarray(4, 4 + len).toString());
              this.buffer = this.buffer.subarray(4 + len);
              if (m.v !== 1) throw Error();
              if (m.event === "status") {
                if (
                  !Array.isArray(m.data?.held) ||
                  typeof m.data.enabled !== "boolean"
                )
                  throw Error();
                this.event(m.data);
                continue;
              }
              const p = this.pending.get(m.id);
              if (!p) throw Error();
              this.pending.delete(m.id);
              m.error
                ? p.bad(Error("Engine rejected the operation"))
                : p.ok(m.data);
            }
          } catch {
            s.destroy();
          }
        });
        try {
          await this.call("hello");
          await this.ready();
        } catch {
          s.destroy();
        }
      });
    };
    setTimeout(connect, 80);
    setTimeout(() => {
      if (!connected && !ended) {
        proc.kill();
        end();
      }
    }, 7000);
  }
  call(op: string, data: object = {}): Promise<any> {
    const s = this.sock;
    if (!s || s.destroyed) return Promise.reject(Error("Engine offline"));
    const id = ++this.serial,
      body = Buffer.from(JSON.stringify({ v: 1, id, op, data }));
    if (body.length > 1048576)
      return Promise.reject(Error("Profile collection too large"));
    const header = Buffer.alloc(4);
    header.writeUInt32LE(body.length);
    return new Promise((ok, bad) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) s.destroy();
      }, 3500);
      this.pending.set(id, {
        ok: (v) => {
          clearTimeout(timer);
          ok(v);
        },
        bad: (e) => {
          clearTimeout(timer);
          bad(e);
        },
      });
      s.write(Buffer.concat([header, body]));
    });
  }
  close() {
    this.closed = true;
    this.sock?.end();
  }
}
