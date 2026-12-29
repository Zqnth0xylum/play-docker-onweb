const statusEl = document.getElementById("status");
const progressEl = document.getElementById("progress");

// 分割した .wasm.gz を順に読み、展開して Blob にまとめる。
async function loadImage() {
  const res = await fetch("./image/manifest.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`manifest.json: HTTP ${res.status}`);
  const { size, chunks } = await res.json();
  const totalMB = (size / 1e6).toFixed(0);
  let loaded = 0;

  async function* read() {
    for (const path of chunks) {
      const part = await fetch(`./${path}`);
      if (!part.ok) throw new Error(`${path}: HTTP ${part.status}`);
      const reader = part.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        loaded += value.byteLength;
        progressEl.value = loaded / size;
        statusEl.textContent = `ダウンロード中… ${(loaded / 1e6).toFixed(0)} / ${totalMB} MB`;
        yield value;
      }
    }
  }

  const it = read();
  const compressed = new ReadableStream({
    async pull(controller) {
      const { done, value } = await it.next();
      if (done) controller.close();
      else controller.enqueue(value);
    },
  });
  return new Response(compressed.pipeThrough(new DecompressionStream("gzip"))).blob();
}

function startContainer(blob) {
  const xterm = new Terminal();
  xterm.open(document.getElementById("terminal"));

  const { master, slave } = openpty();
  // 入力の加工はコンテナ側の端末に任せ、こちらはそのまま渡す。
  const t = slave.ioctl("TCGETS");
  t.iflag &= ~(ISTRIP | INLCR | IGNCR | ICRNL | IXON);
  t.oflag &= ~OPOST;
  t.lflag &= ~(ECHO | ECHONL | ICANON | ISIG | IEXTEN);
  slave.ioctl("TCSETS", new Termios(t.iflag, t.oflag, t.cflag, t.lflag, t.cc));
  xterm.loadAddon(master);

  const worker = new Worker("./worker.js");
  worker.onerror = (e) => fail(e.message);
  // 最初の出力（プロンプトなど）でカーソルが動いたら、起動完了とみなす。
  const firstOutput = xterm.onCursorMove(() => {
    firstOutput.dispose();
    statusEl.textContent = "起動しました。ターミナルをクリックして入力できます。";
  });

  worker.postMessage({ type: "init", imagename: URL.createObjectURL(blob) });
  new TtyServer(slave).start(worker);
  xterm.focus();
}

function fail(message) {
  progressEl.hidden = true;
  statusEl.textContent = `起動できませんでした: ${message}`;
}

async function main() {
  if (!window.crossOriginIsolated) {
    // 通常はこの直後に coi-serviceworker.js がページを再読み込みする。
    setTimeout(() => fail("このブラウザでは必要な機能が使えません。プライベートモードを解除するか、最新のChromeでお試しください。"), 5000);
    return;
  }
  const blob = await loadImage();
  progressEl.hidden = true;
  statusEl.textContent = "Linuxを起動しています…";
  startContainer(blob);
}

main().catch((e) => fail(e.message));
