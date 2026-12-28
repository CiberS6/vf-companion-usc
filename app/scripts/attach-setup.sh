#!/usr/bin/env bash
# Makes the release v<version> with the setup zip, the updater and the notes in release/notes-<version>.md, and publishes it. GitHub does it, from a temporary branch.
# Push the code first. When the run is green: git -C publish/github push origin --delete upload-<version>
# usage: bash scripts/attach-setup.sh <version>
set -euo pipefail
v="${1:?version}"; zip="vf-companion-usc-setup-$v.zip"; bat=vf-companion-usc-updater.bat
cd "$(dirname "$0")/.."; root="$PWD"; work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
mkdir -p "$work/.github/workflows"; cd "$work"
cp "$root/release/$zip" "$root/release/$bat" .; cp "$root/release/notes-$v.md" notes.md; echo "*.bat -text" > .gitattributes; sha256sum "$zip" "$bat" | sed 's/ \*/  /' > sum.txt
cat > .github/workflows/release.yml <<Y
name: Attach setup
on:
  push:
    branches: [upload-$v]
permissions:
  contents: write
jobs:
  attach:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - run: |
          sha256sum -c sum.txt
          gh release view v$v > /dev/null 2>&1 || gh release create v$v --draft --target main --title "VF Companion for USC $v" --notes-file notes.md
          gh release upload v$v $zip $bat --clobber
          mkdir check && gh release download v$v -p $zip -p $bat -D check
          (cd check && sha256sum -c ../sum.txt)
          gh release edit v$v --draft=false --target main
        env:
          GH_TOKEN: \${{ github.token }}
          GH_REPO: \${{ github.repository }}
Y
git init -q -b "upload-$v"
git config user.name "$(git -C "$root/publish/github" config user.name)"; git config user.email "$(git -C "$root/publish/github" config user.email)"
git add -A 2> /dev/null; git commit -qm "Temporary: attach the $v setup to its release"
GIT_TERMINAL_PROMPT=0 git push -q "$(git -C "$root/publish/github" remote get-url origin)" "upload-$v"
