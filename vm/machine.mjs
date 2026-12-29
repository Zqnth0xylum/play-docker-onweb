// Node で VM を動かすための共通処理。設定はブラウザ側 (site/vm.js) と揃えること。
import fs from "node:fs";
import path from "node:path";
import { V86 } from "v86";

const dir = import.meta.dirname;
const out = path.join(dir, "out");

export function createMachine(extra = {}) {
  const disk = path.join(out, "disk.img");
  return new V86({
    wasm_path: path.join(dir, "node_modules/v86/build/v86.wasm"),
    bios: { url: path.join(dir, "bios/seabios.bin") },
    vga_bios: { url: path.join(dir, "bios/vgabios.bin") },
    memory_size: 512 * 1024 * 1024,
    vga_memory_size: 2 * 1024 * 1024,
    virtio_console: true,
    disable_speaker: true,
    hda: { url: disk, async: true, size: fs.statSync(disk).size },
    autostart: true,
    ...extra,
  });
}

// 画面に出ない ttyS0 のシェルでコマンドを実行し、出力と終了コードを返す。
export function createControl(emulator) {
  let text = "";
  let seq = 0;
  emulator.add_listener("serial0-output-byte", (b) => { text += String.fromCharCode(b); });
  const until = async (re, ms) => {
    const t0 = Date.now();
    for (;;) {
      const m = text.match(re);
      if (m) return m;
      if (Date.now() - t0 > ms) throw new Error(`timeout: ${re}\n${text.slice(-2000)}`);
      await new Promise((r) => setTimeout(r, 20));
    }
  };
  return {
    until,
    async run(cmd, ms = 60000) {
      const id = ++seq;
      text = "";
      emulator.serial0_send(`{ ${cmd}\n} 2>&1; echo "@@""${id}:$?@@"\n`);
      const m = await until(new RegExp(`@@${id}:(\\d+)@@`), ms);
      const body = text.slice(0, m.index).replace(/\r/g, "");
      return { code: Number(m[1]), out: body };
    },
  };
}
