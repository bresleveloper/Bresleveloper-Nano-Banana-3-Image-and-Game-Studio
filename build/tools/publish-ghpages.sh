#!/usr/bin/env bash
# Publish the tested static layout to the gh-pages branch: app/, root index.html (redirect), .nojekyll. Nothing else.
set -euo pipefail
REPO=/home/user/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio
WT=/tmp/claude-0/s/877933909353/scratchpad/ghp
SRC=$(git -C "$REPO" rev-parse --short HEAD)
git -C "$REPO" worktree remove --force "$WT" 2>/dev/null || true
rm -rf "$WT"
if git -C "$REPO" ls-remote --exit-code --heads origin gh-pages >/dev/null 2>&1; then
  git -C "$REPO" fetch -q origin gh-pages
  git -C "$REPO" worktree add -q -B gh-pages "$WT" FETCH_HEAD
else
  git -C "$REPO" worktree add -q --orphan -b gh-pages "$WT"
fi
cd "$WT"
find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -r "$REPO/app" ./app
cp "$REPO/index.html" ./index.html
touch .nojekyll
git add -A
if git diff --cached --quiet; then echo "gh-pages: no change"; else
  git commit -q -m "Publish NB3 Studio from $SRC (claude/vigilant-babbage-1kkqak)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_015a26MzgRY6mTBNJLVCPsMU"
  for i in 1 2 3 4; do git push -q -u origin gh-pages && break || sleep $((2**i)); done
fi
git log --oneline -1
cd "$REPO"; git worktree remove --force "$WT"
