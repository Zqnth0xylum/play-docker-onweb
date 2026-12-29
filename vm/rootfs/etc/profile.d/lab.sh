export HOME=/root TERM=xterm-256color DOCKER_CLI_HINTS=false BUILDKIT_PROGRESS=plain COMPOSE_PROGRESS=plain BUILDX_NO_DEFAULT_ATTESTATIONS=1
# 先頭の OSC 777 は画面に出ない目印。サイト側が「コマンドが終わった」ことと終了コードを知るために使う。
PS1='\[\e]777;$?\a\e[32m\]docker-lab\[\e[0m\]:\w# '
cd /root
