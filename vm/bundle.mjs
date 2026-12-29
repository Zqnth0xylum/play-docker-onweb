// VM のデータを、静的ホスティングから少しずつ読める形に分割・圧縮する。
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";

const site = process.argv[2];
const CHUNK = 512 * 1024;
const PART = 20_000_000;
const zstd = promisify(zlib.zstdCompress);
const level = (n) => ({ params: { [zlib.constants.ZSTD_c_compressionLevel]: n } });

const state = await zstd(fs.readFileSync("out/state.bin"), level(17));
// 公開し直したときに古いキャッシュと混ざらないよう、内容ごとにフォルダを分ける。
const id = crypto.createHash("sha256").update(state).digest("hex").slice(0, 12);
const dir = path.join(site, "vm", id);
fs.mkdirSync(path.join(dir, "disk"), { recursive: true });

const parts = [];
for (let i = 0; i < state.length; i += PART) {
  const name = `state.${parts.length}`;
  fs.writeFileSync(path.join(dir, name), state.subarray(i, i + PART));
  parts.push(`vm/${id}/${name}`);
}

const diskSize = fs.statSync("out/disk.img").size;
const fd = fs.openSync("out/disk.img");
const offsets = Array.from({ length: Math.ceil(diskSize / CHUNK) }, (_, i) => i * CHUNK);
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let at; (at = offsets.shift()) !== undefined;) {
    const buf = Buffer.alloc(CHUNK);
    fs.readSync(fd, buf, 0, CHUNK, at);
    // ファイル名の形式は v86 の use_parts に合わせている。
    fs.writeFileSync(path.join(dir, "disk", `d-${at}-${at + CHUNK}.img.zst`), await zstd(buf, level(12)));
  }
}));

fs.writeFileSync(path.join(site, "vm", "manifest.json"), JSON.stringify({
  state: { size: state.length, parts },
  disk: { url: `vm/${id}/disk/d.img.zst`, size: diskSize, chunk: CHUNK },
}));

const vendor = path.join(site, "vendor");
fs.mkdirSync(vendor, { recursive: true });
for (const [from, to] of [
  ["node_modules/v86/build/libv86.js", "libv86.js"],
  ["node_modules/v86/build/v86.wasm", "v86.wasm"],
  ["node_modules/@xterm/xterm/lib/xterm.js", "xterm.js"],
  ["node_modules/@xterm/xterm/css/xterm.css", "xterm.css"],
  ["node_modules/@xterm/addon-fit/lib/addon-fit.js", "addon-fit.js"],
  ["bios/seabios.bin", "seabios.bin"],
  ["bios/vgabios.bin", "vgabios.bin"],
]) fs.copyFileSync(from, path.join(vendor, to));
console.log(`state: ${(state.length / 1e6).toFixed(0)} MB (${parts.length} parts)`);
