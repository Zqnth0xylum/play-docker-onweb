import { cheatsheet } from "./cheatsheet.js";
import { explain } from "./explain.js";
import { lessons } from "./lessons.js";
import { startVM } from "./vm.js";

const $ = (id) => document.getElementById(id);
// 文字列は必ずテキストとして入れる（ターミナルの出力を HTML として解釈させない）。
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== false));
  return node;
}

// ---- 進み具合（VM は再読み込みで初期化されるので、レッスン単位で保存する） ----
const saved = (() => { try { return JSON.parse(localStorage.getItem("docker-lab")) || {}; } catch { return {}; } })();
const finished = new Set(saved.finished || []);
let lessonNo = Math.min(Math.max(0, saved.lesson | 0), lessons.length - 1);
let stepNo = 0;
let vm = null;
const save = () => { try { localStorage.setItem("docker-lab", JSON.stringify({ lesson: lessonNo, finished: [...finished] })); } catch {} };

// ---- 画面の大きさ（条件は style.css と揃える） ----
const phone = matchMedia("(max-width: 600px), (max-width: 860px) and (min-height: 500px)");
// 画面キーボードが出ても、見えている範囲にページ全体を収める。
const view = window.visualViewport;
function fitView() {
  if (!view || view.scale > 1.01) return; // 指で拡大している間は動かさない
  document.body.style.setProperty("--view-height", `${view.height}px`);
  document.body.style.setProperty("--view-top", `${view.offsetTop}px`);
  document.body.classList.toggle("keyboard", innerHeight - view.height > 120);
}
view?.addEventListener("resize", fitView);
view?.addEventListener("scroll", fitView);
fitView();

// ---- ターミナル ----
const term = new Terminal({ fontSize: phone.matches ? 12 : 14, scrollback: 5000, cursorBlink: true, theme: { background: "#0d1117", foreground: "#e6edf3" },
  fontFamily: 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace' });
const fit = new FitAddon.FitAddon();
term.loadAddon(fit);
term.open($("terminal"));

let promptMark = null; // 今のプロンプトの行
let running = 0;       // 実行を始めた時刻（0 は入力待ち）
let ready = false;

function readCommand(from, to) {
  const lines = [];
  let joined = false;
  let inCommand = true;
  for (let y = from; y < to; y++) {
    const line = term.buffer.active.getLine(y);
    if (!line) continue;
    // 折り返した行はつなぐ。シェルは入力行を自分で改行して折り返すので、右端まで埋まった入力行も続きとみなす。
    const next = term.buffer.active.getLine(y + 1);
    const full = line.getCell(term.cols - 1)?.getChars() !== "";
    const wraps = next?.isWrapped || (inCommand && full);
    const text = line.translateToString(!wraps);
    if (joined) lines[lines.length - 1] += text;
    else lines.push(text);
    joined = wraps;
    if (!wraps) inCommand = false;
  }
  const cmd = lines.shift()?.match(/^docker-lab:\S* ?# ?(.*)$/)?.[1].trim() ?? "";
  return { cmd, output: lines.join("\n") };
}

// VM 側のプロンプトに仕込んだ目印。前のコマンドの終了コードが付いてくる。
term.parser.registerOscHandler(777, (data) => {
  const buf = term.buffer.active;
  const now = buf.baseY + buf.cursorY;
  const from = promptMark && !promptMark.isDisposed ? promptMark.line : -1;
  if (from === now) return true; // 行の書き直し
  const result = from >= 0 && now > from ? { ...readCommand(from, now), code: Number(data) } : null;
  promptMark?.dispose();
  promptMark = term.registerMarker(0);
  running = 0;
  updateStatus();
  if (ready && result?.cmd) onCommand(result);
  return true;
});

function send(text) { if (ready) { vm.input(text); term.focus(); } }
function insert(cmd) { send(cmd); }
term.onData((d) => {
  if (!ready) return;
  if (d.includes("\r") && !running) { running = Date.now(); }
  vm.input(d);
});

function updateStatus() {
  if (!ready) return;
  const sec = running ? Math.floor((Date.now() - running) / 1000) : 0;
  $("status-text").textContent = sec >= 2 ? `実行中… ${sec}秒（ブラウザの中で動くため、初めて使う機能は時間がかかります）` : "入力できます。コマンドを打ってEnterを押してください。";
}
setInterval(updateStatus, 1000);

// ---- レッスン ----
const normalize = (s) => s.trim().replace(/\s+/g, " ");
let checking = false;

async function onCommand(result) {
  showExplanation(result);
  const step = lessons[lessonNo].steps[stepNo];
  if (!step) return;
  const cmd = normalize(result.cmd);
  if (step.check) {
    if (checking) return;
    checking = true;
    const ok = (await vm.run(step.check)) === 0;
    checking = false;
    if (ok && step === lessons[lessonNo].steps[stepNo]) completeStep();
    return;
  }
  const typed = step.match ? step.match.test(cmd) : cmd === normalize(step.cmd);
  // 対話コンテナの終了コードは、中で最後に打ったコマンド次第なので問わない。
  if (typed && (step.inside || (result.code !== 0) === !!step.fails)) completeStep();
}

function completeStep() {
  stepNo++;
  if (stepNo >= lessons[lessonNo].steps.length) { finished.add(lessonNo); save(); renderSelect(); }
  renderLesson();
  showStep();
}

function showStep() {
  document.querySelector(".step.now, .finished")?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function commandRow(cmd) {
  return el("div", { className: "cmd-row" }, el("span", { className: "cmd", textContent: cmd }),
    el("button", { type: "button", textContent: "入力", ariaLabel: `${cmd} をターミナルに入力`, disabled: !ready, onclick: () => insert(cmd) }));
}

function renderStep(step, i) {
  const state = i < stepNo ? "done" : i === stepNo ? "now" : "todo";
  const li = el("li", { className: `step ${state}` }, el("h3", { textContent: `${state === "done" ? "✓ " : ""}${i + 1}. ${step.title}` }));
  if (state === "todo") return li;
  if (step.goal) {
    li.append(el("p", { textContent: step.goal }));
    if (state === "now") li.append(el("details", {}, el("summary", { textContent: "ヒントを見る" }), commandRow(step.hint)));
    return li;
  }
  li.append(el("p", { textContent: step.text }), commandRow(step.cmd));
  if (step.inside) li.append(...step.inside.map(commandRow));
  if (step.fails) li.append(el("p", { textContent: "ここではエラーになるのが正解です。" }));
  if (step.point) li.append(el("p", { className: "point", textContent: step.point }));
  if (state === "now") li.append(el("button", { type: "button", textContent: "この手順を飛ばす", onclick: completeStep }));
  return li;
}

function renderLesson() {
  const lesson = lessons[lessonNo];
  const last = lessonNo === lessons.length - 1;
  const done = stepNo >= lesson.steps.length;
  $("lesson").replaceChildren(
    el("h2", { textContent: `${lessonNo + 1}. ${lesson.title}` }),
    el("p", { textContent: lesson.intro }),
    el("ol", { className: "steps" }, ...lesson.steps.map(renderStep)),
    ...(done ? [el("div", { className: "finished" }, el("p", { textContent: last
      ? "総合演習まで終わりました。Dockerの基本操作は一通り身についています。" : "このレッスンは終わりです。結果の読み方を確かめたら、次に進みましょう。" }))] : []),
    el("div", { className: "nav" },
      el("button", { type: "button", textContent: "前のレッスン", disabled: lessonNo === 0, onclick: () => openLesson(lessonNo - 1) }),
      el("button", { type: "button", textContent: "次のレッスン", className: done && !last ? "primary" : "", disabled: last, onclick: () => openLesson(lessonNo + 1) })),
  );
}

function renderSelect() {
  $("lesson-select").replaceChildren(...lessons.map((l, i) =>
    el("option", { value: i, selected: i === lessonNo, textContent: `${i + 1}. ${l.title}${finished.has(i) ? "（完了）" : ""}` })));
}

function openLesson(n) {
  lessonNo = n;
  stepNo = 0;
  save();
  renderSelect();
  renderLesson();
  if (phone.matches) selectTab("lesson");
  $("lesson").scrollTop = 0;
}

// ---- 結果の読み方・チートシート ----
function showExplanation(result) {
  const info = explain(result);
  const box = $("explain");
  const head = el("p", {}, el("code", { textContent: result.cmd }));
  if (!info) {
    box.replaceChildren(head, el("p", { textContent: result.output.trim() ? "正常に終わりました。" : "何も表示されずに終わりました。エラーがなければ成功です。" }));
  } else {
    box.replaceChildren(...[
      head,
      el("h3", { textContent: info.title, className: info.error ? "error" : "" }),
      info.summary && el("p", { textContent: info.summary }),
      info.items.length > 0 && el("dl", {}, ...info.items.map((it) =>
        el("div", {}, el("dt", { textContent: it.name }), el("dd", {}, it.value ? el("code", { textContent: it.value }) : null, it.text)))),
      info.next && el("p", {}, el("strong", { textContent: "次にすること: " }), info.next),
    ].filter(Boolean));
  }
  box.scrollTop = 0;
  // スマホではレッスンと同じ場所に出るので、エラーのときだけ切り替え、ほかは印で知らせる。
  if (phone.matches && document.body.dataset.tab === "lesson" && !info?.error) $("tab-explain").classList.add("unread");
  else selectTab("explain");
}

const tabs = () => (phone.matches ? ["lesson", "explain", "cheat"] : ["explain", "cheat"]);
function selectTab(name) {
  if (!tabs().includes(name)) name = "explain";
  document.body.dataset.tab = name;
  if (name === "explain") $("tab-explain").classList.remove("unread");
  for (const t of ["lesson", "explain", "cheat"]) {
    $(`tab-${t}`).setAttribute("aria-selected", String(t === name));
    $(`tab-${t}`).tabIndex = t === name ? 0 : -1;
    if (t !== "lesson") $(t).hidden = t !== name; // レッスンの表示は style.css で決める
  }
}
for (const t of ["lesson", "explain", "cheat"]) {
  $(`tab-${t}`).onclick = () => { selectTab(t); if (t === "lesson") showStep(); };
  $(`tab-${t}`).onkeydown = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const all = tabs();
    const other = all[(all.indexOf(t) + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    selectTab(other);
    $(`tab-${other}`).focus();
  };
}

function renderCheatsheet() {
  const list = el("div");
  const search = el("input", { type: "search", placeholder: "やりたいこと、コマンドで絞り込む", ariaLabel: "チートシートを絞り込む" });
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const groups = cheatsheet.map(([title, rows]) => [title, rows.filter((r) => `${title} ${r.join(" ")}`.toLowerCase().includes(q))]).filter(([, rows]) => rows.length);
    list.replaceChildren(...(groups.length ? groups.map(([title, rows]) => el("section", {}, el("h3", { textContent: title }),
      ...rows.map(([cmd, text]) => el("div", { className: "row" },
        /^docker /.test(cmd) ? el("button", { type: "button", className: "cmd", textContent: cmd, title: "ターミナルに入力", onclick: () => insert(cmd) }) : el("span", { className: "cmd", textContent: cmd }),
        el("span", { textContent: text }))))) : [el("p", { textContent: "見つかりませんでした。別の言葉で試してください。" })]));
  };
  search.oninput = draw;
  draw();
  $("cheat").replaceChildren(search, list);
}

// ---- 起動 ----
$("lesson-select").onchange = (e) => openLesson(Number(e.target.value));
$("reset").onclick = () => { if (confirm("作ったコンテナやファイルを消して、環境を最初の状態に戻しますか？レッスンの完了記録は残ります。")) location.reload(); };
$("explain").append(el("p", { textContent: "コマンドを実行すると、ここに結果の読み方が表示されます。" }));
renderSelect();
renderLesson();
renderCheatsheet();
selectTab("lesson"); // パソコンでは「結果の読み方」になる
phone.addEventListener("change", () => { term.options.fontSize = phone.matches ? 12 : 14; selectTab("lesson"); });

// 以前の公開版が登録した Service Worker は使わないので外す。
navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});

try {
  vm = await startVM((at, size) => {
    $("progress").value = at / size;
    $("status-text").textContent = at < size ? `練習環境を読み込んでいます… ${(at / 1e6).toFixed(0)} / ${(size / 1e6).toFixed(0)} MB` : "起動しています…";
  });
  $("progress").hidden = true;
  vm.onOutput((bytes) => term.write(bytes));
  const resize = () => { fit.fit(); vm.resize(term.cols, term.rows); };
  new ResizeObserver(resize).observe($("terminal"));
  resize();
  vm.input("\r");
  ready = true;
  $("status").classList.add("ready");
  updateStatus();
  renderLesson();
  term.focus();
} catch (e) {
  $("progress").hidden = true;
  $("status-text").textContent = `練習環境を起動できませんでした（${e.message}）。ページを再読み込みするか、パソコンの最新のChromeかEdgeでお試しください。`;
}
