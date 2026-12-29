# play-docker-onweb

ブラウザの中で本物のDockerを動かしながら、基本操作を練習できる学習サイトです。

公開ページ: https://zqnth0xylum.github.io/play-docker-onweb/

- **レッスン:** 全10回。コンテナの起動から、イメージ作成、ボリューム、ネットワーク、Compose、総合演習まで
- **ターミナル:** Docker 28が入ったLinuxを、WebAssemblyのPCエミュレーター[v86](https://github.com/copy/v86)で動かします
- **結果の読み方:** 実際の出力やエラーを読み取って説明します
- **チートシート:** クリックするとターミナルに入力されます

## 仕組み

`docker buildx build`が、Docker入りLinuxのディスクを作り、一度起動してDockerが使える状態を保存します。ページは、その状態を読み込んで続きから動かします。サーバー側の処理はありません。

| 場所 | 内容 |
|---|---|
| `site/lessons.js` | レッスンの文章と手順 |
| `site/explain.js` | 結果とエラーの説明 |
| `site/cheatsheet.js` | チートシート |
| `vm/rootfs/root/` | 練習用のファイル |
| `vm/images.txt` | `docker pull`できるイメージの一覧 |
| `vm/build-state.mjs` | 起動済みの状態を作る処理 |

## 手元で動かす

```powershell
docker buildx build -o dist .
docker run --rm -p 127.0.0.1:8080:80 -v "${PWD}/dist:/usr/share/nginx/html:ro" nginx:alpine
```

http://localhost:8080 を開きます。

## 公開する

`main`ブランチにpushすると、GitHub Actionsがビルドして公開します。

## 制限

- 初回に約80MBを読み込みます
- インターネットにはつながりません。使えるイメージは`vm/images.txt`にあるものだけです
- 作ったコンテナやファイルは、ページを再読み込みすると消えます

`vm/bios/`は[v86](https://github.com/copy/v86/tree/master/bios)に含まれるSeaBIOSとVGABIOS（いずれもLGPL）です。
