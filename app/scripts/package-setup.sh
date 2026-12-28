#!/usr/bin/env bash
# Puts the modified USC, the skin, the app and the setup in release/vf-companion-usc-setup-<version>.zip.
# Run "npm run build" and "npm run package" first, and build.sh in the USC folder.
set -euo pipefail
cd "$(dirname "$0")/.."
client=/d/USC_MAXXIVE; skin=$client/game/skins/Nightfall-VF
version=$(node -p 'require("./package.json").version')
name=vf-companion-usc-setup-$version; out="$PWD/release/$name"
app="$PWD/release/vf-companion-usc-$version"
[ -d "$app" ] || { echo "Run npm run package first"; exit 1; }
rm -rf "$out" "$out.zip"; mkdir -p "$out/files/skins/Nightfall-VF" "$out/files/companion"
cp setup/* "$out/"; echo "$version" > "$out/version.txt"
cp "$client/source/bin/usc-game.exe" "$out/files/"
cp "$client/source/LICENSE.md" "$out/files/LICENSE-USC.md"
bash "$client/deps.sh" source/bin/usc-game.exe "$out/files"
git -C "$skin" archive HEAD | tar -x -C "$out/files/skins/Nightfall-VF"
rm -f "$out/files/skins/Nightfall-VF"/{skin.cfg,nautica.json,.gitignore,.gitmodules}
cp -r "$app/." "$out/files/companion/"
if grep -rIlF -e "$(git config user.email)" -e "$USERNAME" "$out"; then echo "Personal data in the files above"; exit 1; fi
if find "$out" -name "*.db" -o -name "*.cfg" -o -name "maps-path.txt" -o -name "phone.json" -o -name "shared.json" | grep .; then echo "Player files in the zip"; exit 1; fi
/c/Windows/System32/tar.exe -a -c -f "$(cygpath -w "$out.zip")" -C "$(cygpath -w "$PWD/release")" "$name"
ls -la "$out.zip"
