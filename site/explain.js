// 実行されたコマンドと実際の出力から、読み方の説明を組み立てる。
// 戻り値: { title, summary, error?, items: [{ name, value?, text }], next? }

// docker の表を、見出しの位置をもとに行ごとのオブジェクトへ変換する。
export function parseTable(output, firstColumn) {
  const lines = output.split("\n");
  const at = lines.findIndex((l) => l.startsWith(firstColumn));
  if (at < 0) return null;
  const cols = [...lines[at].matchAll(/\S+(?: \S+)*/g)].map((m) => ({ name: m[0], from: m.index }));
  return lines.slice(at + 1).filter((l) => l.trim()).map((line) =>
    Object.fromEntries(cols.map((c, i) => [c.name, line.slice(c.from, cols[i + 1]?.from).trim()])));
}

const errors = [
  [/container name "\/?([^"]+)" is already in use/, (m) => ({
    summary: `「${m[1]}」という名前のコンテナがすでにあります。止まっているコンテナも名前を使い続けます。`,
    next: `docker rm -f ${m[1]} で消すか、--name で別の名前を付けます。` })],
  [/Bind for \S*?:(\d+) failed: port is already allocated|address already in use/, (m) => ({
    summary: `手元の${m[1] ? `${m[1]}番` : ""}ポートを、別のコンテナが使っています。`,
    next: "docker ps のPORTSで使っているコンテナを探すか、-p の左側の番号を変えます。失敗したコンテナは作りかけで残るので、同じ名前を使うなら先に docker rm で消します。" })],
  [/cannot remove container.*container is running/s, () => ({
    summary: "動いているコンテナは、そのままでは削除できません。",
    next: "docker stop で止めてから消すか、docker rm -f で強制的に消します。" })],
  [/unable to remove repository reference|image is being used by|image has dependent child/, () => ({
    summary: "このイメージを使っているコンテナ、またはイメージが残っているため、削除できません。",
    next: "docker ps -a で使っているコンテナを探し、先に docker rm で消します。" })],
  [/volume is in use/, () => ({
    summary: "コンテナがこのボリュームを使っているため、削除できません。",
    next: "docker ps -a で使っているコンテナを探し、先に削除します。" })],
  [/has active endpoints/, () => ({
    summary: "ネットワークにつながっているコンテナがあるため、削除できません。",
    next: "つながっているコンテナを先に削除します。" })],
  [/No such container: (\S+)/, (m) => ({
    summary: `「${m[1]}」というコンテナはありません。名前の打ち間違いか、すでに削除されています。`,
    next: "docker ps -a で正しい名前を確かめます。" })],
  [/No such (image|volume|network)|(?:volume|network) \S+ not found/i, () => ({
    summary: "指定した名前のものが見つかりません。",
    next: "docker images、docker volume ls、docker network ls で名前を確かめます。" })],
  [/container \S+ is not running/, () => ({
    summary: "コンテナが止まっているため、中でコマンドを実行できません。",
    next: "docker start で動かしてから、もう一度試します。" })],
  [/registry-1\.docker\.io|pull access denied|manifest unknown|failed to resolve source metadata/, () => ({
    summary: "イメージを取得できませんでした。",
    next: "この練習環境はインターネットにつながっていません。使えるのは hello-world、alpine:3.22、nginx:alpine-slim の3つです。タグ（コロンの後ろ）まで正しく書いてあるかも確かめてください。" })],
  [/failed to read dockerfile|no such file or directory.*[Dd]ockerfile/, () => ({
    summary: "今のフォルダにDockerfileが見つかりません。",
    next: "cd ~/my-site のように、Dockerfileがあるフォルダに移動します。" })],
  [/requires (?:exactly |at least )?(\d+) argument/, () => ({
    summary: "コマンドに必要な指定が足りないか、多すぎます。",
    next: "docker build なら、最後の「.」を忘れていないか確かめます。" })],
  [/no configuration file provided/, () => ({
    summary: "今のフォルダにcompose.yamlが見つかりません。",
    next: "cd ~/compose-app で移動します。" })],
  [/unknown (?:shorthand )?flag|unknown command|is not a docker command/, () => ({
    summary: "コマンドかオプションのつづりが違います。",
    next: "チートシートと見比べてください。コマンドの後ろに --help を付けると、使い方が表示されます。" })],
  [/^(?:-?sh|\/bin\/sh): (\S+): not found/m, (m) => ({
    summary: `「${m[1]}」というコマンドはありません。`,
    next: "つづりと、間の空白を確かめてください。" })],
  [/curl: \(7\)|curl: \(56\)|Connection refused/, () => ({
    summary: "接続できませんでした。そのポートで待ち受けているものがありません。",
    next: "docker ps で、コンテナが動いているか、PORTSに番号が出ているかを確かめます。起動直後なら、少し待ってからもう一度試します。" })],
  [/can't open '([^']+)': No such file/, (m) => ({
    summary: `コンテナの中に ${m[1]} がありません。`,
    next: "ボリュームのファイルを読むには、-v ボリューム名:/フォルダ でつなぎます。" })],
  [/No such file or directory|can't cd to/, () => ({
    summary: "指定したファイルかフォルダがありません。",
    next: "ls で今のフォルダの中身、pwd で今の場所を確かめます。" })],
];

function statusText(s) {
  if (/^Up/.test(s)) return "動いています。";
  const code = s.match(/^Exited \((\d+)\)/)?.[1];
  if (code === "0") return "正常に終わりました。";
  if (code === "137") return "外から強制的に止められました。";
  if (code === "143") return "停止の指示を受けて止まりました。";
  if (code) return "エラーで終わりました。docker logs で原因を確かめます。";
  if (/^Created/.test(s)) return "作られただけで、起動していません。起動に失敗したときもこうなります。";
  return "コンテナの状態です。";
}

function portText(p) {
  const m = p.match(/:(\d+)->(\d+)/);
  if (m) return `手元の${m[1]}番につなぐと、コンテナの${m[2]}番に届きます。`;
  return p ? "コンテナの中で使うポートです。矢印がないので、手元からはつながりません。" : "公開しているポートはありません。";
}

function explainPs(output, all) {
  const rows = parseTable(output, "CONTAINER ID");
  if (!rows) return null;
  const title = "コンテナの一覧";
  if (!rows.length) return { title, summary: all
    ? "コンテナは1つもありません。"
    : "見出しだけなので、今動いているコンテナはありません。止まったコンテナは docker ps -a で見られます。", items: [] };
  const r = rows[0];
  const up = rows.filter((x) => /^Up/.test(x.STATUS)).length;
  return { title, summary: `コンテナが${rows.length}個あり、そのうち${up}個が動いています。${rows.length > 1 ? "一番上の行を例に説明します。" : ""}`, items: [
    { name: "CONTAINER ID", value: r["CONTAINER ID"], text: "自動で付く番号です。名前の代わりに使えます。" },
    { name: "IMAGE", value: r.IMAGE, text: "元になったイメージです。" },
    { name: "COMMAND", value: r.COMMAND, text: "コンテナが最初に動かすプログラムです。これが終わるとコンテナも止まります。" },
    { name: "STATUS", value: r.STATUS, text: statusText(r.STATUS) },
    { name: "PORTS", value: r.PORTS, text: portText(r.PORTS) },
    { name: "NAMES", value: r.NAMES, text: "stopやrmで指定する名前です。--name を付けないと自動で決まります。" },
  ] };
}

function explainRun(output, cmd) {
  const items = [];
  if (/Unable to find image '([^']+)'/.test(output)) {
    items.push({ name: "Unable to find image", value: output.match(/Unable to find image .([^']+)/)[1], text: "手元にイメージがなかったという知らせです。エラーではなく、続けて自動で取得します。" });
    items.push({ name: "Pull complete", text: "イメージの部品（レイヤー）の取得が終わったという意味です。" });
    const digest = output.match(/Digest: (sha256:\w{12})/);
    if (digest) items.push({ name: "Digest", value: `${digest[1]}…`, text: "イメージの中身から計算した識別番号です。" });
  }
  if (/Hello from Docker!/.test(output)) {
    items.push({ name: "Hello from Docker!", text: "ここから下は、コンテナの中のプログラムが出力した文章です。" });
    return { title: "コンテナが動きました", summary: "イメージの用意、コンテナの作成、実行までが1つのコマンドで行われました。", items };
  }
  const id = output.match(/^([0-9a-f]{64})$/m);
  if (id) {
    items.push({ name: "長い英数字", value: `${id[1].slice(0, 12)}…`, text: "コンテナのIDです。docker ps には先頭の12文字が表示されます。" });
    const port = cmd.match(/(?:-p|--publish)[ =]?(\d+):(\d+)/);
    if (port) items.push({ name: "-p", value: `${port[1]}:${port[2]}`, text: `手元の${port[1]}番を、コンテナの${port[2]}番につなぎました。curl localhost:${port[1]} で確かめられます。` });
    return { title: "裏で動き始めました", summary: "IDが表示されれば起動しています。動き続けているかは docker ps で確かめます。", items };
  }
  if (/ -(it|ti)\b/.test(cmd)) return { title: "コンテナから抜けました", summary: "シェルを終えたので、コンテナも止まりました。--rm を付けていなければ、docker ps -a に残っています。", items };
  if (!output.trim()) return { title: "何も表示されずに終わりました", summary: "表示がないのは、エラーなく終わったという意味です。", items };
  return { title: "コンテナの実行結果", summary: "表示されたのは、コンテナの中のコマンドが出力した内容です。", items };
}

const rules = [
  [/^docker (ps|container ls)\b/, (o, c) => explainPs(o, / (-a|--all)\b/.test(c))],
  [/^docker (run|container run)\b/, explainRun],
  [/^docker (images|image ls)\b/, (o) => {
    const rows = parseTable(o, "REPOSITORY");
    if (!rows?.length) return { title: "イメージの一覧", summary: "手元にイメージはありません。", items: [] };
    const r = rows[0];
    return { title: "イメージの一覧", summary: `手元にイメージが${rows.length}個あります。一番上の行を例に説明します。`, items: [
      { name: "REPOSITORY", value: r.REPOSITORY, text: "イメージの名前です。" },
      { name: "TAG", value: r.TAG, text: "バージョンなどを表す札です。省略するとlatestになります。" },
      { name: "IMAGE ID", value: r["IMAGE ID"], text: "イメージの番号です。同じIDなら、名前が違っても中身は同じです。" },
      { name: "CREATED", value: r.CREATED, text: "イメージが作られた時期です。取得した時期ではありません。" },
      { name: "SIZE", value: r.SIZE, text: "使っている容量です。" },
    ] };
  }],
  [/^docker (pull|image pull)\b/, (o) => ({ title: "イメージを取得しました", summary: /up to date/.test(o) ? "手元のイメージは、すでに最新です。" : "取得が終わりました。docker images で確かめられます。", items: [
    { name: "Pull complete", text: "イメージの部品（レイヤー）ごとに表示されます。" },
    { name: "Status", value: o.match(/Status: (.*)/)?.[1], text: "新しく取得したか、すでに最新だったかがわかります。" } ] })],
  [/^docker (build|buildx build|image build)\b/, (o) => {
    const cached = (o.match(/CACHED/g) || []).length;
    const items = [
      { name: "[internal] load …", text: "Dockerfileや必要なファイルを読み込んでいます。" },
      { name: "[1/2] FROM …", text: "Dockerfileの命令を上から1つずつ実行しています。数字は「何番目/全部でいくつ」です。" },
      { name: "naming to …", value: o.match(/naming to (?:docker\.io\/library\/)?(\S+)/)?.[1], text: "できたイメージに付いた名前です。" },
    ];
    if (cached) items.splice(2, 0, { name: "CACHED", text: "前回と同じ手順なので、結果を使い回しました。2回目以降が速いのはこのためです。" });
    return { title: "イメージができました", summary: "「naming to」の行まで進み、ERRORがなければ成功です。docker images で確かめられます。", items };
  }],
  [/^docker (container )?logs\b/, (o) => {
    const access = o.match(/"(GET|HEAD) (\S+) [^"]*" (\d{3})/);
    return { title: "コンテナのログ", summary: "コンテナの中のプログラムが出力した記録です。古いものが上、新しいものが下です。", items: [
      ...(/\[notice\]/.test(o) ? [{ name: "[notice]", text: "ただのお知らせです。[error]があれば、そこを最初に読みます。" }] : []),
      ...(access ? [{ name: "アクセスの記録", value: `${access[1]} ${access[2]} ${access[3]}`, text: `${access[2]} が要求され、結果は${access[3]}でした。200は成功、404は「見つからない」です。` }] : []),
    ] };
  }],
  [/^docker (container )?exec\b/, () => ({ title: "コンテナの中での実行結果", summary: "表示されたのは、動いているコンテナの中で実行した結果です。手元のLinuxのものではありません。", items: [] })],
  [/^docker (container )?(stop|start|restart|rm)\b/, (o, c) => {
    const verb = c.match(/^docker (?:container )?(\w+)/)[1];
    const done = { stop: "止めました。まだ残っていて、docker start で再開できます。", start: "動かしました。", restart: "動かし直しました。", rm: "削除しました。中で変えたファイルも消えています。" }[verb];
    return { title: "成功しました", summary: `指定した名前がそのまま表示されたら成功です。コンテナを${done}`, items: [] };
  }],
  [/^docker (rmi|image rm)\b/, () => ({ title: "イメージを削除しました", summary: "", items: [
    { name: "Untagged", text: "イメージの名前を外しました。" }, { name: "Deleted", text: "ほかで使われていない中身を消しました。" } ] })],
  [/^docker volume create\b/, (o) => ({ title: "ボリュームを作りました", summary: `「${o.trim()}」ができました。-v ${o.trim()}:/フォルダ でコンテナにつなぎます。`, items: [] })],
  [/^docker volume ls\b/, (o) => {
    const rows = parseTable(o, "DRIVER") || [];
    return { title: "ボリュームの一覧", summary: `ボリュームが${rows.length}個あります。`, items: rows.length ? [
      { name: "DRIVER", value: rows[0].DRIVER, text: "保存のしかたです。localは、このマシンの中に保存します。" },
      { name: "VOLUME NAME", value: rows[0]["VOLUME NAME"], text: "-v で指定する名前です。" } ] : [] };
  }],
  [/^docker network create\b/, () => ({ title: "ネットワークを作りました", summary: "長い英数字はネットワークのIDです。--network で名前を指定して使います。", items: [] })],
  [/^docker network ls\b/, () => ({ title: "ネットワークの一覧", summary: "bridge、host、noneの3つは最初からあります。", items: [
    { name: "NAME", text: "--network で指定する名前です。" }, { name: "DRIVER", text: "つなぎ方の種類です。普段使うのはbridgeです。" } ] })],
  [/^docker (volume|network) rm\b/, () => ({ title: "削除しました", summary: "名前が表示されたら成功です。", items: [] })],
  [/^docker compose up\b/, () => ({ title: "まとめて動かしました", summary: "1行が、作ったもの1つに対応します。", items: [
    { name: "Network … Created", text: "コンテナ同士をつなぐネットワークを自動で作りました。" },
    { name: "Container … Started", text: "コンテナが動き始めました。名前は「フォルダ名-サービス名-番号」です。" } ] })],
  [/^docker compose ps\b/, (o) => {
    const rows = parseTable(o, "NAME") || [];
    return { title: "Composeのコンテナ一覧", summary: `${rows.length}個のコンテナが動いています。`, items: rows.length ? [
      { name: "SERVICE", value: rows[0].SERVICE, text: "compose.yamlに書いた名前です。コンテナ同士はこの名前で通信できます。" },
      { name: "STATUS", value: rows[0].STATUS, text: statusText(rows[0].STATUS) },
      { name: "PORTS", value: rows[0].PORTS, text: portText(rows[0].PORTS || "") } ] : [] };
  }],
  [/^docker compose logs\b/, () => ({ title: "全コンテナのログ", summary: "縦線の左がコンテナ名、右がその出力です。どのコンテナの記録かを左側で見分けます。", items: [] })],
  [/^docker compose down\b/, () => ({ title: "まとめて片付けました", summary: "コンテナとネットワークを止めて削除しました。イメージとボリュームは残ります。", items: [] })],
  [/^docker container prune\b/, (o) => ({ title: "止まったコンテナを削除しました", summary: "", items: [
    { name: "Deleted Containers", text: "削除したコンテナのIDです。何も出なければ、対象がなかったという意味です。" },
    { name: "Total reclaimed space", value: o.match(/reclaimed space: (.*)/)?.[1], text: "空いた容量です。" } ] })],
  [/^docker system df\b/, (o) => {
    const r = parseTable(o, "TYPE")?.[0];
    return { title: "使っている容量", summary: "Dockerが使っている容量を種類ごとに表示します。", items: [
      { name: "TOTAL / ACTIVE", value: r && `${r.TOTAL} / ${r.ACTIVE}`, text: "全体の数と、そのうち使われている数です（イメージの行）。" },
      { name: "RECLAIMABLE", value: r?.RECLAIMABLE, text: "使われていないものを消すと空く容量です。" } ] };
  }],
  [/^docker (container )?stats\b/, () => ({ title: "使用量", summary: "", items: [
    { name: "CPU %", text: "CPUをどれだけ使っているかです。" }, { name: "MEM USAGE / LIMIT", text: "使っているメモリと、使える上限です。" } ] })],
  [/^curl\b/, (o) => ({ title: "Webサーバーから返事がありました", summary: /Welcome to nginx/.test(o) ? "nginxの最初のページです。<title>の「Welcome to nginx!」が目印です。" : "表示されたのは、サーバーが返したページの中身（HTML）です。", items: [] })],
  [/^cat (\.\/)?Dockerfile$/, () => ({ title: "Dockerfileの読み方", summary: "上から順に実行される手順書です。", items: [
    { name: "FROM", text: "元にするイメージです。ここに手を加えていきます。" }, { name: "COPY", text: "左のファイルを、イメージの中の右の場所に入れます。" } ] })],
  [/^cat (\.\/)?compose\.yaml$/, () => ({ title: "compose.yamlの読み方", summary: "字下げが、どの項目に属するかを表します。", items: [
    { name: "services", text: "動かすコンテナの一覧です。webとvisitorの2つがあります。" }, { name: "image", text: "使うイメージです。" },
    { name: "ports", text: "docker run の -p と同じです。" }, { name: "command", text: "コンテナで動かすコマンドです。" },
    { name: "depends_on", text: "先に動かしておくコンテナです。" }, { name: "stop_grace_period", text: "止めるときに待つ時間です。練習用に短くしています。" } ] })],
];

export function explain({ cmd, output, code }) {
  if (code !== 0) {
    if (code === 130) return { title: "中断しました", summary: "Ctrl + C で止めました。", items: [] };
    for (const [re, fn] of errors) {
      const m = output.match(re);
      if (m) return { title: "エラーの読み方", error: true, items: [], ...fn(m) };
    }
    return { title: "エラーで終わりました", error: true, items: [], summary: "「Error」や「failed」を含む行に、原因が書かれていることが多いです。",
      next: "コマンドのつづり、名前、空白をお手本と見比べてください。" };
  }
  // 「A && B」は最後のコマンドの結果を説明する。
  const last = cmd.replace(/'[^']*'|"[^"]*"/g, (q) => q.replace(/&&/g, "＆＆")).split("&&").pop().trim();
  for (const [re, fn] of rules) if (re.test(last)) return fn(output, last);
  return null;
}
