// Hardware-free smoke test against the real Windows pipe. No output bindings.
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { createConnection } = require("node:net");
const { once } = require("node:events");
const { setTimeout: delay } = require("node:timers/promises");
const assert = require("node:assert/strict");
const { defaults } = require("./model.cjs");
async function test() {
  const token = randomBytes(16).toString("hex");
  const p = spawn(
    "build/bin/KeyRemapperEngine.exe",
    [token, String(process.pid)],
    { windowsHide: true },
  );
  const exit = once(p, "exit");
  let socket;
  const timer = setTimeout(() => {
    socket?.destroy();
    p.kill();
    process.exitCode = 1;
  }, 12000);
  try {
    for (let i = 0; i < 50; i++) {
      const client = createConnection("\\\\.\\pipe\\KeyRemapper-" + token);
      try {
        await once(client, "connect");
        socket = client;
        break;
      } catch {
        client.destroy();
        await delay(100);
      }
    }
    assert.ok(socket, "No native connection");
    let buf = Buffer.alloc(0),
      id = 0,
      received = 0;
    const stream = socket[Symbol.asyncIterator]();
    async function call(op, data = {}) {
      const payload = Buffer.from(JSON.stringify({ v: 1, id: ++id, op, data }));
      const header = Buffer.alloc(4);
      header.writeUInt32LE(payload.length);
      socket.write(header);
      socket.write(payload);
      for (;;) {
        while (buf.length < 4 || buf.length < 4 + buf.readUInt32LE()) {
          const part = await stream.next();
          assert.ok(!part.done);
          buf = Buffer.concat([buf, part.value]);
        }
        const end = buf.readUInt32LE() + 4;
        const msg = JSON.parse(buf.subarray(4, end));
        buf = buf.subarray(end);
        if (msg.event === "status") {
          received++;
          continue;
        }
        assert.equal(msg.v, 1);
        assert.equal(msg.id, id);
        assert.ok(!msg.error, msg.error);
        return msg.data;
      }
    }
    assert.equal((await call("hello")).enabled, false);
    const { profiles, active } = defaults();
    assert.equal(
      (await call("profiles.sync", { profiles, active, automatic: false }))
        .profile,
      active,
    );
    assert.ok(Array.isArray(await call("devices.list")));
    assert.equal((await call("engine.enable")).enabled, true);
    assert.equal((await call("layer.set", { index: 1 })).layer, 1);
    assert.equal((await call("engine.disable")).enabled, false);
    assert.ok(received >= 2);
    socket.end();
    assert.equal((await exit)[0], 0);
    console.log("Windows engine and pipe smoke test passed");
  } finally {
    clearTimeout(timer);
    socket?.destroy();
    if (p.exitCode === null) p.kill();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
