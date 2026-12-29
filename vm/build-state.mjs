// VM を起動し、Docker が使える状態になったところを out/state.bin に保存する。
import fs from "node:fs";
import { createMachine, createControl } from "./machine.mjs";

const emulator = createMachine({
  bzimage: { url: new URL("out/vmlinuz", import.meta.url).pathname },
  initrd: { url: new URL("out/initramfs", import.meta.url).pathname },
  cmdline: "root=/dev/sda rootfstype=ext4 rw modules=ext4,ata_piix,sd_mod console=ttyS0 tsc=reliable mitigations=off init_on_free=1 quiet",
});
const control = createControl(emulator);

async function must(cmd, ms) {
  const r = await control.run(cmd, ms);
  if (r.code !== 0) throw new Error(`${cmd}\n${r.out}`);
  return r.out;
}

await control.until(/# /, 120000);
await must("PS1= PS2=; stty -echo; export PATH=/usr/sbin:/usr/bin:/sbin:/bin HOME=/root");
await must("for i in $(seq 120); do docker info >/dev/null 2>&1 && break; sleep 1; done; docker info >/dev/null", 180000);
// 展開に時間のかかるイメージは取得済みにしておく（hello-world は pull の練習用に残す）。
for (const image of ["alpine:3.22", "nginx:alpine-slim"]) await must(`docker pull -q ${image}`, 180000);
// 一度ずつ動かしてカーネルモジュールなどを読み込ませ、よく使うプログラムだけをメモリに残す。
await must("docker run --rm -p 8080:80 -d --name warmup nginx:alpine-slim && docker rm -f warmup", 120000);
await must("sync; echo 3 > /proc/sys/vm/drop_caches", 30000);
await must("docker run --rm alpine:3.22 true; docker ps -a; sync", 120000);
await new Promise((r) => setTimeout(r, 2000));

const state = new Uint8Array(await emulator.save_state());
fs.writeFileSync(new URL("out/state.bin", import.meta.url), state);
console.log(`state.bin: ${(state.length / 1e6).toFixed(0)} MB`);
process.exit(0);
