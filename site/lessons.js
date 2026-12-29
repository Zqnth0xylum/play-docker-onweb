// 手順の書き方
//   cmd    お手本のコマンド      inside  コンテナの中で打つコマンド
//   match  完了とみなす入力（省略時は cmd と同じ入力）
//   fails  わざと失敗させる手順   check   VM 内で実行する答え合わせ（演習用）
export const lessons = [
  {
    title: "最初のコンテナを動かす",
    intro: "コンテナは、アプリと、それを動かすのに必要なものを1つにまとめて動かす仕組みです。その元になるひな形をイメージと呼びます。右のターミナルでは本物のDockerが動いています。",
    steps: [
      { title: "コンテナを動かす", cmd: "docker run hello-world", text: "イメージが手元になければ取得し、コンテナを作って動かします。", point: "「Hello from Docker!」が出れば成功です。" },
      { title: "動いているコンテナを見る", cmd: "docker ps", text: "今動いているコンテナの一覧です。", point: "見出しだけで空のはずです。hello-worldは文章を出すとすぐ終わるためです。" },
      { title: "止まったコンテナも見る", cmd: "docker ps -a", text: "-a（all）を付けると、終わったコンテナも表示されます。", point: "STATUSの「Exited (0)」は、正常に終わったという意味です。" },
      { title: "イメージを見る", cmd: "docker images", match: /^docker (images|image ls)$/, text: "手元にあるイメージの一覧です。", point: "さっき取得したhello-worldがあるはずです。alpineとnginxは、待ち時間を減らすために最初から入れてあります。" },
    ],
  },
  {
    title: "コンテナの中に入る",
    intro: "コンテナの中には、専用のファイルやプログラムが入っています。小さなLinuxであるalpineの中に入って確かめます。",
    steps: [
      { title: "中に入って操作する", cmd: "docker run -it --name my-alpine alpine:3.22 sh", inside: ["cat /etc/os-release", "ls /", "exit"], text: "-itは、コンテナの中のシェルと対話するための指定です。入ったら次の3つを順に試します。", point: "プロンプトが「docker-lab」から「/ #」に変わったら、コンテナの中です。" },
      { title: "抜けた後の状態を見る", cmd: "docker ps -a", text: "exitでシェルを終えると、コンテナも止まります。", point: "my-alpineがExitedになっています。コンテナは、最初に起動したプログラムが終わると止まります。" },
      { title: "もう一度動かす", cmd: "docker start my-alpine", text: "止まったコンテナは、作り直さなくても再開できます。", point: "成功すると、コンテナの名前だけが表示されます。" },
      { title: "外から中のコマンドを実行する", cmd: "docker exec my-alpine cat /etc/alpine-release", text: "execを使うと、動いているコンテナの中でコマンドを1つ実行できます。", point: "コンテナの中のAlpineのバージョンが表示されます。" },
      { title: "削除する", cmd: "docker rm -f my-alpine", text: "使い終わったコンテナを消します。-fは、動いていても強制的に止めて消す指定です。" },
    ],
  },
  {
    title: "Webサーバーを動かす",
    intro: "実際の用途に近い、動き続けるコンテナを扱います。WebサーバーのnginxをDockerで動かします。",
    steps: [
      { title: "裏で動かす", cmd: "docker run -d --name web -p 8080:80 nginx:alpine-slim", text: "-dは裏で動かす、--nameは名前を付ける、-p 8080:80は「手元の8080番を、コンテナの80番につなぐ」という指定です。", point: "長い英数字はコンテナのIDです。表示されれば起動しています。" },
      { title: "動いているか確かめる", cmd: "docker ps", text: "今度はSTATUSがUpになります。", point: "PORTSの「8080->80」が、つないだポートです。" },
      { title: "アクセスする", cmd: "curl localhost:8080", match: /^curl (http:\/\/)?localhost:8080\/?$/, text: "curlは、Webページをターミナルで取得するコマンドです。", point: "「Welcome to nginx!」を含むHTMLが返れば成功です。起動直後でつながらないときは、数秒待ってからもう一度実行してください。" },
      { title: "ログを見る", cmd: "docker logs web", text: "コンテナが出力した内容を確認します。うまく動かないときに最初に見る場所です。", point: "最後の行に、さっきのアクセス（GET / … 200）が残っています。" },
      { title: "止める", cmd: "docker stop web", text: "コンテナを止めます。消えたわけではないので、docker startで再開できます。" },
      { title: "削除する", cmd: "docker rm web", text: "止まったコンテナを削除します。" },
    ],
  },
  {
    title: "エラーを読んで直す",
    intro: "よくあるエラーをわざと起こして、読み方と直し方を覚えます。失敗しても壊れないので安心してください。",
    steps: [
      { title: "準備", cmd: "docker run -d --name web -p 8080:80 nginx:alpine-slim", text: "まず、普通にコンテナを動かします。" },
      { title: "同じ名前で動かしてみる", fails: true, cmd: "docker run -d --name web nginx:alpine-slim", text: "同じ名前のコンテナは2つ作れません。", point: "「already in use（すでに使われている）」を探してください。" },
      { title: "同じポートで動かしてみる", fails: true, cmd: "docker run -d --name web2 -p 8080:80 nginx:alpine-slim", text: "名前を変えても、手元のポートは1つのコンテナしか使えません。", point: "「port is already allocated（ポートは使用中）」を探してください。" },
      { title: "ポートを変えて直す", cmd: "docker rm web2 && docker run -d --name web2 -p 8081:80 nginx:alpine-slim", match: /docker run (?=.*--name web2)(?=.*-p 8081:80).*nginx:alpine-slim$/, text: "失敗したweb2は作りかけで残っているので、消してから8081番で動かし直します。", point: "コロンの左（手元側）だけを変えれば十分です。" },
      { title: "動いているコンテナを消してみる", fails: true, cmd: "docker rm web", text: "動いているコンテナは、そのままでは消せません。" },
      { title: "まとめて片付ける", cmd: "docker rm -f web web2", match: /^docker rm (-f|--force) (web web2|web2 web)$/, text: "名前を並べると、まとめて削除できます。" },
    ],
  },
  {
    title: "自分のイメージを作る",
    intro: "Dockerfileという手順書から、自分専用のイメージを作ります。練習用のファイルをmy-siteフォルダに用意してあります。",
    steps: [
      { title: "フォルダに移動する", cmd: "cd ~/my-site", match: /^cd (~\/|\/root\/)?my-site\/?$/, text: "cdは、作業するフォルダを移るコマンドです。" },
      { title: "Dockerfileを読む", cmd: "cat Dockerfile", text: "catはファイルの中身を表示します。", point: "FROMは元にするイメージ、COPYは中に入れるファイルの指定です。" },
      { title: "イメージを作る", cmd: "docker build -t my-site:1.0 .", text: "-tは名前とバージョン（タグ）、最後の「.」は今のフォルダを使うという意味です。初回は1分ほどかかることがあります。", point: "最後の「.」を忘れやすいので注意してください。" },
      { title: "できたか確かめる", cmd: "docker images", match: /^docker (images|image ls)$/, text: "一覧にmy-siteが増えているはずです。" },
      { title: "自分のイメージを動かす", cmd: "docker run -d --name site -p 8080:80 my-site:1.0", text: "使い方は、公開されているイメージと同じです。" },
      { title: "表示を確かめる", cmd: "curl localhost:8080", match: /^curl (http:\/\/)?localhost:8080\/?$/, text: "用意したページが返ってきます。", point: "「Hello from my image」と出れば成功です。起動直後でつながらないときは、数秒待ってからもう一度実行してください。" },
      { title: "中身を変えて作り直す", cmd: "echo '<h1>Version 2</h1>' > index.html && docker build -t my-site:2.0 .", match: /docker build -t my-site:2\.0 \.$/, text: "ファイルを書き換えても、作ったイメージは変わりません。反映するには作り直します。", point: "タグを変えたので、1.0も残っています。" },
      { title: "片付ける", cmd: "docker rm -f site", text: "コンテナを消しても、イメージは残ります。" },
    ],
  },
  {
    title: "データを残す",
    intro: "コンテナを消すと、中のファイルも消えます。残したいデータは、ボリュームという保存場所に置きます。",
    steps: [
      { title: "ボリュームを作る", cmd: "docker volume create mydata", text: "mydataという名前の保存場所を作ります。" },
      { title: "コンテナから書き込む", cmd: "docker run --rm -v mydata:/data alpine:3.22 sh -c 'echo hello > /data/memo.txt'", text: "-v mydata:/dataは、ボリュームをコンテナの/dataにつなぐ指定です。--rmを付けたので、コンテナは終わるとすぐ消えます。", point: "何も表示されなければ成功です。" },
      { title: "別のコンテナから読む", cmd: "docker run --rm -v mydata:/data alpine:3.22 cat /data/memo.txt", text: "書き込んだコンテナはもうありません。新しいコンテナから読んでみます。", point: "「hello」と出れば、データが残っています。" },
      { title: "つながないとどうなるか", fails: true, cmd: "docker run --rm alpine:3.22 cat /data/memo.txt", text: "-vを付けないと、ボリュームは見えません。" },
      { title: "一覧を見る", cmd: "docker volume ls", text: "作ったボリュームが並びます。" },
      { title: "削除する", cmd: "docker volume rm mydata", text: "ボリュームを消すと、データも消えます。実際の環境では慎重に実行してください。" },
    ],
  },
  {
    title: "コンテナ同士をつなぐ",
    intro: "Webアプリとデータベースのように、複数のコンテナを連携させるにはネットワークを使います。",
    steps: [
      { title: "ネットワークを作る", cmd: "docker network create app-net", text: "コンテナ同士が通信するための専用ネットワークを作ります。" },
      { title: "その中でサーバーを動かす", cmd: "docker run -d --name web --network app-net nginx:alpine-slim", text: "今回は-pを付けません。手元には公開せず、同じネットワークの中だけで使います。" },
      { title: "別のコンテナからアクセスする", cmd: "docker run --rm --network app-net alpine:3.22 wget -qO- http://web", text: "同じネットワークの中では、コンテナの名前がそのまま宛先になります。", point: "「Welcome to nginx!」のHTMLが返れば、webという名前でつながっています。" },
      { title: "外からは見えない", fails: true, cmd: "curl localhost:8080", text: "-pで公開していないので、手元からはつながりません。" },
      { title: "片付ける", cmd: "docker rm -f web && docker network rm app-net", text: "コンテナを消してから、ネットワークを消します。" },
    ],
  },
  {
    title: "Composeでまとめて動かす",
    intro: "コンテナが増えると、長いコマンドを毎回打つのは大変です。Composeでは、設定をファイルに書いてまとめて動かします。",
    steps: [
      { title: "フォルダに移動する", cmd: "cd ~/compose-app", match: /^cd (~\/|\/root\/|\.\.\/)?compose-app\/?$/, text: "練習用のファイルを用意してあります。" },
      { title: "設定ファイルを読む", cmd: "cat compose.yaml", text: "webと、webに5秒ごとにアクセスするvisitorの2つが書かれています。", point: "portsは-p、imageはイメージ名です。今まで打った指定がファイルになっています。" },
      { title: "まとめて動かす", cmd: "docker compose up -d", text: "ネットワークの作成からコンテナの起動まで、まとめて行います。初回は1分ほどかかることがあります。" },
      { title: "状態を見る", cmd: "docker compose ps", text: "このファイルで動かしたコンテナだけが表示されます。" },
      { title: "ログを見る", cmd: "docker compose logs", text: "2つのコンテナのログが、名前付きで並びます。", point: "visitorの行にnginxのtitleが出ていれば、2つがつながっています。" },
      { title: "まとめて片付ける", cmd: "docker compose down", text: "コンテナもネットワークもまとめて消えます。" },
    ],
  },
  {
    title: "後片付け",
    intro: "使い終わったコンテナやイメージは、消すまで容量を使い続けます。確認してから消す習慣を付けます。",
    steps: [
      { title: "練習用のコンテナを作る", cmd: "docker run --name old hello-world", text: "すぐ終わるコンテナを1つ作ります。" },
      { title: "使っている容量を見る", cmd: "docker system df", text: "種類ごとの数と容量が表示されます。", point: "RECLAIMABLEは、消せば空く容量です。" },
      { title: "イメージを消してみる", fails: true, cmd: "docker rmi hello-world", text: "止まっていても、使っているコンテナがあるとイメージは消せません。" },
      { title: "止まったコンテナを一括削除する", cmd: "docker container prune -f", text: "止まっているコンテナをすべて消します。-fは確認の質問を省く指定です。", point: "実際の環境では、先にdocker ps -aで中身を確認してください。" },
      { title: "もう一度イメージを消す", cmd: "docker rmi hello-world", text: "今度は消せます。", point: "UntaggedとDeletedが表示されれば成功です。" },
    ],
  },
  {
    title: "総合演習",
    intro: "お手本なしで挑戦します。迷ったらチートシートを見ても、ヒントを開いてもかまいません。結果は自動で確かめます。",
    steps: [
      { title: "Webサーバーを公開する", goal: "nginx:alpine-slimをshopという名前で裏で動かし、手元の9000番ポートで見られるようにしてください。", hint: "docker run -d --name shop -p 9000:80 nginx:alpine-slim", check: "[ \"$(docker inspect -f '{{.State.Running}}' shop)\" = true ] && curl -fs --retry 8 --retry-delay 1 --retry-all-errors localhost:9000" },
      { title: "中のページを書き換える", goal: "shopの中の/usr/share/nginx/html/index.htmlを、OPENという文字に書き換えてください。", hint: "docker exec shop sh -c 'echo OPEN > /usr/share/nginx/html/index.html'", check: "curl -fs --retry 8 --retry-delay 1 --retry-all-errors localhost:9000 | grep -q OPEN" },
      { title: "自分のイメージを作る", goal: "~/my-siteのDockerfileから、my-shop:1.0という名前のイメージを作ってください。", hint: "cd ~/my-site && docker build -t my-shop:1.0 .", check: "docker image inspect my-shop:1.0" },
      { title: "作ったイメージに入れ替える", goal: "今のshopを消し、my-shop:1.0を使って、同じ名前と同じポートで動かしてください。", hint: "docker rm -f shop && docker run -d --name shop -p 9000:80 my-shop:1.0", check: "[ \"$(docker inspect -f '{{.Config.Image}} {{.State.Running}}' shop)\" = 'my-shop:1.0 true' ] && curl -fs --retry 8 --retry-delay 1 --retry-all-errors localhost:9000" },
      { title: "片付ける", goal: "shopコンテナと、my-shop:1.0イメージの両方を削除してください。", hint: "docker rm -f shop && docker rmi my-shop:1.0", check: "! docker inspect shop && ! docker image inspect my-shop:1.0" },
    ],
  },
];
