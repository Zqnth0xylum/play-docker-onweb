# play-docker-onweb

ブラウザで動くコンテナです。公開ページ: https://zqnth0xylum.github.io/play-docker-onweb/

[container2wasm](https://github.com/container2wasm/container2wasm)でコンテナイメージをWebAssemblyに変換し、GitHub Pagesだけで動かします。

## 公開する

1. このフォルダの中身を、GitHubリポジトリの`main`ブランチにpushする
2. Settings → Pages → Build and deployment → Sourceを「GitHub Actions」にする
3. Actionsタブで「Deploy to GitHub Pages」を実行する

## 中身を変える

`image/Dockerfile`を編集してpushします。イメージが大きいほど、初回の読み込みが長くなります。

## 手元でビルドする（Docker Desktop）

PowerShellでこのフォルダを開いて実行します。

```powershell
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "${PWD}:/work" -w /work docker:cli sh -c "apk add --no-cache bash curl coreutils tar && bash build.sh"
docker run --rm -p 127.0.0.1:8080:80 -v "${PWD}/dist:/usr/share/nginx/html:ro" nginx:alpine
```

http://localhost:8080 を開きます。

## できないこと

- `docker`コマンドの実行（動くのは変換済みのコンテナ1つ）
- コンテナからのネットワーク接続
- 変更内容の保存（再読み込みで初期状態に戻る）
