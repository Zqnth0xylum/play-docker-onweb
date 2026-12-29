#!/usr/bin/env bash
# image/Dockerfile を WASM に変換し、公開用ファイル一式を dist/ に作る。
# 必要なもの: Linux(amd64), docker + buildx, curl, tar, gzip, split, sha256sum
set -euo pipefail
cd "$(dirname "$0")"

C2W_VERSION=v0.8.5
C2W_SHA256=95112619c1d9dd61d2b1000ac5695e935ec05c100f6a854c093e0f3c875908f4
COI_VERSION=0.1.7
IMAGE=pages-container
WORK=.build
OUT=dist

rm -rf "$WORK" "$OUT"
mkdir -p "$WORK/bin" "$WORK/src" "$OUT/image"

echo "==> container2wasm $C2W_VERSION を取得"
REPO=https://github.com/container2wasm/container2wasm
curl -fsSL -o "$WORK/c2w.tar.gz" "$REPO/releases/download/$C2W_VERSION/container2wasm-$C2W_VERSION-linux-amd64.tar.gz"
echo "$C2W_SHA256  $WORK/c2w.tar.gz" | sha256sum -c -
tar -xzf "$WORK/c2w.tar.gz" -C "$WORK/bin"
curl -fsSL "$REPO/archive/refs/tags/$C2W_VERSION.tar.gz" | tar -xz -C "$WORK/src" --strip-components=1

echo "==> イメージをビルドして WASM に変換"
docker buildx build --platform linux/amd64 --load -t "$IMAGE" image
"$WORK/bin/c2w" "$IMAGE" "$WORK/out.wasm"

echo "==> 圧縮して分割"
gzip -9 -c "$WORK/out.wasm" > "$WORK/out.wasm.gz"
ID=$(sha256sum "$WORK/out.wasm.gz" | cut -c1-12)
split -b 20000000 "$WORK/out.wasm.gz" "$OUT/image/$ID."
CHUNKS=$(cd "$OUT/image" && printf '"image/%s",' "$ID".*)
printf '{"size":%s,"chunks":[%s]}\n' "$(wc -c < "$WORK/out.wasm.gz" | tr -d ' ')" "${CHUNKS%,}" > "$OUT/image/manifest.json"

echo "==> ページを組み立て"
cp site/* "$OUT/"
EX="$WORK/src/examples/wasi-browser/htdocs"
cp -R "$EX/browser_wasi_shim" "$EX/worker-util.js" "$EX/wasi-util.js" "$OUT/"
# 公式の worker.js はドメイン直下での配信が前提。https://USER.github.io/REPO/ でも動くよう相対パスにする。
sed 's#location\.origin + "/#"./#g' "$EX/worker.js" > "$OUT/worker.js"
if grep -q 'location\.origin' "$OUT/worker.js"; then
  echo "worker.js のパスを書き換えられませんでした" >&2
  exit 1
fi
curl -fsSL -o "$OUT/coi-serviceworker.js" "https://cdn.jsdelivr.net/npm/coi-serviceworker@$COI_VERSION/coi-serviceworker.js"

du -sh "$OUT"
