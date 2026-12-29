// Docker 入り Linux (VM) をブラウザ内で動かす。設定は vm/machine.mjs と揃えること。

async function loadState({ size, parts }, onProgress) {
  const data = new Uint8Array(size);
  let at = 0;
  for (const url of parts) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      data.set(value, at);
      at += value.length;
      onProgress(at, size);
    }
  }
  return data.buffer;
}

export async function startVM(onProgress) {
  const res = await fetch("./vm/manifest.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`manifest.json: HTTP ${res.status}`);
  const { state, disk } = await res.json();
  const buffer = await loadState(state, onProgress);

  const emulator = new window.V86({
    wasm_path: "./vendor/v86.wasm",
    bios: { url: "./vendor/seabios.bin" },
    vga_bios: { url: "./vendor/vgabios.bin" },
    memory_size: 512 * 1024 * 1024,
    vga_memory_size: 2 * 1024 * 1024,
    virtio_console: true,
    disable_speaker: true,
    disable_keyboard: true,
    disable_mouse: true,
    hda: { url: disk.url, async: true, size: disk.size, use_parts: true, fixed_chunk_size: disk.chunk },
    initial_state: { buffer },
    autostart: true,
  });
  await new Promise((resolve) => emulator.add_listener("emulator-started", resolve));

  // 画面に出ないシェル (ttyS0)。時刻合わせと、演習の答え合わせに使う。
  let text = "";
  let seq = 0;
  let queue = Promise.resolve();
  emulator.add_listener("serial0-output-byte", (b) => { text += String.fromCharCode(b); });
  const run = (cmd) => {
    const result = queue.then(async () => {
      const id = ++seq;
      text = "";
      emulator.serial0_send(`{ ${cmd}\n} >/dev/null 2>&1; echo "@@""${id}:$?@@"\n`);
      for (let i = 0; i < 600; i++) {
        const m = text.match(new RegExp(`@@${id}:(\\d+)@@`));
        if (m) return Number(m[1]);
        await new Promise((r) => setTimeout(r, 50));
      }
      return -1;
    });
    queue = result;
    return result;
  };
  await run(`date -s @${Math.floor(Date.now() / 1000)}`);

  const encoder = new TextEncoder();
  return {
    run,
    onOutput: (fn) => emulator.add_listener("virtio-console0-output-bytes", fn),
    input: (s) => emulator.bus.send("virtio-console0-input-bytes", encoder.encode(s)),
    resize: (cols, rows) => emulator.bus.send("virtio-console0-resize", [cols, rows]),
  };
}
