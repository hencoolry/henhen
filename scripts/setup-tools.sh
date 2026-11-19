#!/usr/bin/env bash
# Installs the command-line tools the skills in .claude/skills depend on.
# Safe to re-run. Remotion and HyperFrames are installed per project via npx when a skill runs.
set -euo pipefail

have() { command -v "$1" >/dev/null 2>&1; }

echo "== ffmpeg"
if have ffmpeg; then ffmpeg -version | head -1
elif have apt-get; then sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg
elif have brew; then brew install ffmpeg
else echo "install ffmpeg manually: https://ffmpeg.org/download.html"; fi

echo "== yt-dlp"
python3 -m pip install -q -U yt-dlp
yt-dlp --version

echo "== whisper (faster-whisper)"
python3 -m pip install -q -U faster-whisper
python3 -c 'import faster_whisper; print("faster-whisper", faster_whisper.__version__)'

echo "== craft-anything-cli"
CRAFT_VERSION=${CRAFT_VERSION:-0.6.1}
if have craft-anything-cli; then craft-anything-cli --version
elif [ "$(uname -s)" = Linux ]; then
  arch=$(uname -m); case $arch in x86_64|aarch64) ;; *) echo "no Linux build for $arch; see https://github.com/storytold/craft-anything#downloads"; arch=; esac
  if [ -n "$arch" ]; then
    tmp=$(mktemp -d); base="https://github.com/storytold/craft-anything/releases/download/v$CRAFT_VERSION"
    tarball="craft-anything-$CRAFT_VERSION-linux-$arch.tar.gz"
    curl -fsSL -o "$tmp/$tarball" "$base/$tarball"
    curl -fsSL -o "$tmp/SHA256SUMS.txt" "$base/SHA256SUMS.txt"
    (cd "$tmp" && grep " $tarball\$" SHA256SUMS.txt | sha256sum -c -)
    tar xzf "$tmp/$tarball" -C "$tmp"
    mkdir -p "$HOME/.local/bin"
    install -m 0755 "$tmp/craft-anything-$CRAFT_VERSION-linux-$arch/bin/craft-anything-cli" "$HOME/.local/bin/craft-anything-cli"
    rm -rf "$tmp"
    "$HOME/.local/bin/craft-anything-cli" --version
    case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) echo "add ~/.local/bin to your PATH so .mcp.json can find craft-anything-cli";; esac
  fi
else
  echo "install Craft Anything from https://github.com/storytold/craft-anything/releases/latest (macOS: the .dmg includes the CLI)"
fi

echo "== node"
if have node; then node --version; else echo "install Node 20+ for Remotion and HyperFrames: https://nodejs.org"; fi

echo "== skills"
ls -1 .claude/skills
echo "done. Refresh the vendored skills later with: npx skills update"
