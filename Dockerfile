# syntax=docker/dockerfile:1
# 学習サイト一式を作る:  docker buildx build -o dist .

# ---- docker pull の取得元になる VM 内レジストリの中身 ----
FROM alpine:3.22 AS registry
RUN apk add --no-cache docker-registry skopeo
COPY vm/rootfs/etc/registry.yml /etc/registry.yml
COPY vm/images.txt /images.txt
RUN set -eu; mkdir -p /var/lib/registry; \
    docker-registry serve /etc/registry.yml >/tmp/registry.log 2>&1 & \
    set -eu; sleep 2; \
    while read -r image; do \
      echo "$image"; \
      skopeo --override-os linux --override-arch 386 copy --retry-times 3 --dest-tls-verify=false \
        "docker://docker.io/library/$image" "docker://127.0.0.1:5000/library/$image"; \
    done < /images.txt

# ---- 学習用 VM (32bit x86 の Alpine + Docker) ----
FROM i386/alpine:3.22 AS rootfs
RUN apk add --no-cache alpine-base linux-virt mkinitfs iptables curl nano \
      docker-engine docker-cli docker-cli-buildx docker-cli-compose docker-registry
RUN echo 'features="base ata scsi ext4 virtio"' > /etc/mkinitfs/mkinitfs.conf \
 && mkinitfs -o /boot/initramfs-vm "$(cat /usr/share/kernel/virt/kernel.release)"
COPY vm/rootfs/ /
RUN chmod +x /sbin/vm-init && passwd -d root
COPY --from=registry /var/lib/registry /var/lib/registry

FROM alpine:3.22 AS disk
RUN apk add --no-cache e2fsprogs
COPY --from=rootfs / /root-fs
RUN mkdir -p /out && cp /root-fs/boot/vmlinuz-virt /out/vmlinuz && cp /root-fs/boot/initramfs-vm /out/initramfs \
 && rm -rf /root-fs/boot/* /root-fs/var/cache/apk/* \
 && printf 'docker-lab\n' > /root-fs/etc/hostname \
 && printf '127.0.0.1 localhost docker-lab\n' > /root-fs/etc/hosts \
 && : > /root-fs/etc/resolv.conf \
 && mke2fs -q -t ext4 -O ^has_journal,^metadata_csum -m 0 -d /root-fs /out/disk.img 1024M

# ---- VM を一度起動し、Docker が使える状態を保存する ----
FROM node:22-alpine AS vm
WORKDIR /vm
COPY vm/package.json vm/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY vm/bios bios
COPY --from=disk /out out
COPY vm/machine.mjs vm/build-state.mjs vm/bundle.mjs ./
RUN node build-state.mjs && node bundle.mjs /site

FROM scratch
COPY --from=vm /site /
COPY site /
