#!/bin/sh
# Install a FractalForge package in a clean distribution container, smoke-test
# the packaged server and the desktop app (under Xvfb), then uninstall.
#   test-install.sh <deb|pacman|makepkg|rpm|appimage> <dir-with-artifacts>
set -eu
kind=$1
dist=$(cd "$2" && pwd)
here=$(cd "$(dirname "$0")/../.." && pwd)
. /etc/os-release
echo "== ${PRETTY_NAME} (${kind})"
app=/opt/FractalForge/fractalforge
server=/opt/FractalForge/resources/server/fractalforge-server

case "$kind" in
  deb)
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y -qq xvfb xauth python3 >/dev/null
    apt-get install -y "$dist"/fractalforge_*_amd64.deb
    ;;
  pacman)
    pacman -Syu --noconfirm --needed xorg-server-xvfb xorg-xauth python >/dev/null
    pacman -U --noconfirm "$dist"/fractalforge-*-x86_64.pkg.tar.zst
    ;;
  makepkg)
    pacman -Syu --noconfirm --needed base-devel xorg-server-xvfb xorg-xauth python >/dev/null
    useradd -m builder
    work=/home/builder/pkg
    mkdir -p "$work"
    cp "$dist"/PKGBUILD "$dist"/fractalforge.install "$dist"/fractalforge-*-linux-x64.tar.gz "$work"/
    tarball=$(ls "$work"/fractalforge-*-linux-x64.tar.gz)
    sum=$(sha256sum "$tarball" | cut -d' ' -f1)
    sed -i "s/^sha256sums=.*/sha256sums=('${sum}')/" "$work/PKGBUILD"
    chown -R builder "$work"
    su builder -c "cd $work && makepkg --nodeps --noconfirm -f"
    pacman -U --noconfirm "$work"/fractalforge-*.pkg.tar.zst
    ;;
  rpm)
    dnf install -y -q xorg-x11-server-Xvfb xauth python3 >/dev/null
    dnf install -y "$dist"/fractalforge-*.x86_64.rpm
    ;;
  appimage)
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    # Libraries an AppImage expects from the host system (Electron runtime).
    apt-get install -y -qq xvfb xauth python3 libgtk-3-0t64 libnss3 libgbm1 libasound2t64 libxss1 libxtst6 \
      libnotify4 libsecret-1-0 >/dev/null
    cd /tmp
    cp "$dist"/FractalForge-*-linux-x86_64.AppImage ./ff.AppImage
    chmod +x ff.AppImage
    ./ff.AppImage --appimage-extract >/dev/null   # containers have no FUSE
    app=/tmp/squashfs-root/AppRun
    server=/tmp/squashfs-root/resources/server/fractalforge-server
    ;;
  *) echo "unknown kind $kind"; exit 2 ;;
esac

test -x "$server"
echo "-- packaged server (no system Python involved: python3 only runs the test client)"
python3 "$here/packaging/smoke/smoke_server.py" "$server"

echo "-- desktop app under Xvfb"
# Containers run as root, where Chromium refuses its sandbox; real installs keep it.
out=$(HOME=/tmp/ffhome xvfb-run -a "$app" --no-sandbox --smoke-test 2>/tmp/electron.err || true)
echo "$out" | grep '"smoke"' || { tail -40 /tmp/electron.err; exit 1; }
echo "$out" | grep -q '"smoke":"pass"'

if [ "$kind" != appimage ]; then
  echo "-- desktop entry and launcher"
  test -f /usr/share/applications/fractalforge.desktop
  command -v fractalforge
  echo "-- uninstall"
  case "$kind" in
    deb) apt-get remove -y fractalforge ;;
    pacman) pacman -R --noconfirm fractalforge ;;
    makepkg) pacman -R --noconfirm fractalforge-bin ;;
    rpm) dnf remove -y fractalforge ;;
  esac
  test ! -e /opt/FractalForge/fractalforge
fi
echo "== OK: ${PRETTY_NAME} (${kind})"
