export const cheatsheet = [
  ["コンテナを動かす", [
    ["docker run hello-world", "イメージからコンテナを作って動かす"],
    ["docker run -d --name web -p 8080:80 nginx:alpine-slim", "裏で動かし、名前を付け、ポートを公開する"],
    ["docker run -it --rm alpine:3.22 sh", "中に入って操作し、抜けたら自動で削除する"],
  ]],
  ["状態を見る", [
    ["docker ps", "動いているコンテナの一覧"],
    ["docker ps -a", "止まったものも含めた一覧"],
    ["docker logs web", "コンテナの出力（ログ）を見る"],
    ["docker inspect web", "設定の詳細を全部見る"],
    ["docker stats --no-stream", "CPUやメモリの使用量を見る"],
  ]],
  ["コンテナを操作する", [
    ["docker exec web ls /", "動いているコンテナの中でコマンドを実行する"],
    ["docker exec -it web sh", "動いているコンテナの中に入る"],
    ["docker stop web", "止める"],
    ["docker start web", "止めたコンテナをまた動かす"],
    ["docker rm web", "止まっているコンテナを削除する"],
    ["docker rm -f web", "動いていても強制的に削除する"],
  ]],
  ["イメージ", [
    ["docker images", "手元にあるイメージの一覧"],
    ["docker pull hello-world", "イメージを取得する"],
    ["docker build -t my-site:1.0 .", "今のフォルダのDockerfileからイメージを作る"],
    ["docker rmi hello-world", "イメージを削除する"],
  ]],
  ["データとネットワーク", [
    ["docker volume create mydata", "ボリューム（データの保存場所）を作る"],
    ["docker run --rm -v mydata:/data alpine:3.22 ls /data", "ボリュームをつないで動かす"],
    ["docker volume ls", "ボリュームの一覧"],
    ["docker volume rm mydata", "ボリュームとデータを削除する"],
    ["docker network create app-net", "コンテナ同士をつなぐネットワークを作る"],
    ["docker network ls", "ネットワークの一覧"],
  ]],
  ["Compose", [
    ["docker compose up -d", "compose.yamlの内容をまとめて動かす"],
    ["docker compose ps", "まとめて動かしたコンテナの一覧"],
    ["docker compose logs", "全コンテナのログを見る"],
    ["docker compose down", "まとめて止めて削除する"],
  ]],
  ["片付け", [
    ["docker container prune -f", "止まっているコンテナをすべて削除する"],
    ["docker system df", "Dockerが使っている容量を見る"],
  ]],
  ["困ったとき（ターミナルのキー操作）", [
    ["Ctrl + C", "実行中のコマンドを中断する"],
    ["Tab", "ファイル名などを補完する"],
    ["↑", "前に打ったコマンドを呼び出す"],
    ["exit", "コンテナの中から抜ける"],
  ]],
];
