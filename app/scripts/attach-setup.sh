#!/usr/bin/env bash
# Attaches the setup zip to the draft release v<version> and publishes it. GitHub does it, from a temporary branch.
# Make the draft on the website first. When the run is green: git -C publish/github push origin --delete upload-<version>
# usage: bash scripts/attach-setup.sh <version>
set -euo pipefail
v="${1:?version}"; zip="vf-companion-usc-setup-$v.zip"
cd "$(dirname "$0")/.."; root="$PWD"; work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
mkdir -p "$work/.github/workflows"; cd "$work"
cp "$root/release/$zip" .; sha256sum "$zip" | sed 's/ \*/  /' > sum.txt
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
          gh release upload v$v $zip --clobber
          mkdir check && gh release download v$v -p $zip -D check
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
