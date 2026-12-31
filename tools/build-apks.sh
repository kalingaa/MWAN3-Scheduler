#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
set -eu
cd "$(dirname "$0")/.."
export PATH="${SDK:?Set SDK to the extracted OpenWrt SDK}/staging_dir/host/bin:$PATH"
export STAGING_DIR_HOST="$SDK/staging_dir/host"
# Read the same package revision used by the full OpenWrt build tree.
# Refuse mismatched pairs before writing either artifact.
version_of() {
	awk -F ':=' '/^PKG_VERSION:=/ {v=$2} /^PKG_RELEASE:=/ {r=$2}
		END {print v "-r" r}' "$1/Makefile"
}
version=$(version_of mwan3-scheduler)
echo "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+-r[1-9][0-9]*$' || exit 1
[ "$version" = "$(version_of luci-app-mwan3-scheduler)" ] || {
	echo "Backend and LuCI package versions differ" >&2
	exit 1
}
mkdir -p dist
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
for pkg in mwan3-scheduler luci-app-mwan3-scheduler; do
	root="$stage/$pkg"
	mkdir "$root"
	cp -R "$pkg/root/." "$root/"
	if [ "$pkg" = mwan3-scheduler ]; then
		deps="mwan3 rpcd ipset iptables-nft ucode ucode-mod-uci ucode-mod-fs ucode-mod-ubus"
	else
		deps="luci-base luci-app-mwan3 mwan3-scheduler"
		cp -R "$pkg/htdocs" "$root/www"
	fi
	find "$root" -type d -exec chmod 755 {} +
	find "$root" -type f -exec chmod 644 {} +
	if [ "$pkg" = mwan3-scheduler ]; then
		chmod 755 "$root/etc/init.d/mwan3-scheduler" "$root/usr/libexec/mwan3-scheduler" "$root/usr/libexec/rpcd/mwan3_scheduler"
	fi
	out="dist/$pkg-$version.apk"
	# Scope simulated root ownership to the staged files and APK builder.
	fakeroot sh -ec 'chown -R 0:0 "$1"; shift; exec apk mkpkg "$@"' sh "$root" \
		-I "name:$pkg" -I "version:$version" -I arch:noarch -I license:GPL-3.0-only \
		-I "description:MWAN3 rule scheduling" -I "depends:$deps" -F "$root" -o "$out"
	apk --allow-untrusted verify "$out"
done
cd dist
sha256sum "mwan3-scheduler-$version.apk" "luci-app-mwan3-scheduler-$version.apk" > SHA256SUMS
