#!/usr/bin/env bash
# Publish the static studio to the gh-pages branch. Published, and nothing else: nano-banana-studio/
# (all of it, image-studio/dev included), app/ (the pages that send old links on), the root index.html and an empty
# .nojekyll. A .env file is never published. It refuses to publish while one of the pages of $NEED is missing.
#
#   bash build/tools/publish-ghpages.sh [--dry-run | --push] [source]
#   bash build/tools/publish-ghpages.sh --dry-run --working-tree
#
#   source          branch or commit to publish (default: main)
#   --dry-run       build in a temporary folder and list the differences from origin/gh-pages; no commit, no push
#   --working-tree  with --dry-run only: build from this checkout's files, uncommitted and untracked ones included,
#                   ignored ones left out
#   --push          push the local gh-pages branch to origin after the commit; without it nothing is pushed
set -euo pipefail

die() { echo "publish-ghpages: $*" >&2; exit 1; }

DRY=0 PUSH=0 WORKING=0 SOURCE=
for arg in "$@"; do
  case $arg in
    --dry-run) DRY=1 ;;
    --push) PUSH=1 ;;
    --working-tree) WORKING=1 ;;
    -*) die "unknown option $arg" ;;
    *) [ -z "$SOURCE" ] || die "give one source only"; SOURCE=$arg ;;
  esac
done
if ((DRY && PUSH)); then die "--dry-run never pushes: drop --push"; fi
if ((WORKING)); then
  ((DRY)) || die "--working-tree goes with --dry-run only; publish from a commit"
  [ -z "$SOURCE" ] || die "--working-tree takes no source"
fi

REPO=$(git -C "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" rev-parse --show-toplevel)
cd "$REPO"
if ((WORKING)); then
  NAME="working tree of $(git rev-parse --abbrev-ref HEAD)"
  SHORT=$(git rev-parse --short HEAD)
else
  SOURCE=${SOURCE:-main}
  SHA=$(git rev-parse --verify -q "$SOURCE^{commit}") || die "no branch or commit '$SOURCE' here (try origin/$SOURCE)"
  NAME=$(git rev-parse --abbrev-ref "$SOURCE")
  NAME=${NAME:-$SOURCE}
  SHORT=$(git rev-parse --short "$SHA")
fi

TMP=$(mktemp -d)
WT=$TMP/gh-pages
trap 'git -C "$REPO" worktree remove --force "$WT" 2>/dev/null || true; rm -rf "$TMP"' EXIT

# Build the site in $OUT.
SITE=(index.html app nano-banana-studio)
NEED=(index.html app/index.html app/tutorial.html nano-banana-studio/index.html
  nano-banana-studio/image-studio/index.html nano-banana-studio/game-studio/index.html)
OUT=$TMP/site
mkdir "$OUT"
if ((WORKING)); then
  git ls-files -z --cached --others --exclude-standard --deduplicate -- "${SITE[@]}"
else
  git ls-tree -r -z --name-only "$SHA" -- "${SITE[@]}"
fi > "$TMP/list"
files=()
while IFS= read -r -d '' f; do
  case /${f,,}/ in */.env* | *.env/*) echo "left out (env file): $f" >&2; continue ;; esac
  if ((WORKING)) && [ ! -e "$f" ]; then continue; fi   # deleted here, not staged yet
  files+=("$f")
done < "$TMP/list"
((${#files[@]})) || die "nothing to publish in $NAME"   # with no paths, git archive would take the whole tree
if ((WORKING)); then
  cp -P --parents -- "${files[@]}" "$OUT"
else
  git archive "$SHA" -- "${files[@]}" | tar -x -C "$OUT"
fi
for f in "${NEED[@]}"; do [ -f "$OUT/$f" ] || die "$NAME lacks $f"; done
touch "$OUT/.nojekyll"

# What origin has now.
LIVE=
rc=0
git ls-remote --exit-code origin refs/heads/gh-pages >/dev/null || rc=$?
case $rc in
  0) git fetch -q --no-tags origin +refs/heads/gh-pages:refs/remotes/origin/gh-pages
     LIVE=$(git rev-parse refs/remotes/origin/gh-pages) ;;
  2) echo "origin has no gh-pages yet" ;;
  *) die "cannot read origin" ;;
esac

if ((DRY)); then
  mkdir "$TMP/live"
  if [ -n "$LIVE" ]; then git archive "$LIVE" | tar -x -C "$TMP/live"; fi
  rc=0
  git -C "$TMP" diff --no-index --no-renames --name-status live site > "$TMP/diff" || rc=$?
  ((rc <= 1)) || die "diff failed"
  echo "dry run: $NAME ($SHORT) against origin/gh-pages ${LIVE:0:7}"
  sed -E $'s#\t(live|site)/#\t#' "$TMP/diff"
  awk '{n[$1]++} END {printf "%d added, %d changed, %d removed\n", n["A"], n["M"], n["D"]}' "$TMP/diff"
  echo "$(find "$OUT" -type f | wc -l) files in the build; nothing committed, nothing pushed"
  exit 0
fi

# Commit on the local gh-pages branch, in a worktree that is removed on exit.
if git show-ref --verify -q refs/heads/gh-pages; then
  if [ -z "$LIVE" ] || git merge-base --is-ancestor "$LIVE" gh-pages; then
    git worktree add -q "$WT" gh-pages                # level with origin, or holding commits not pushed yet
  elif git merge-base --is-ancestor gh-pages "$LIVE"; then
    git worktree add -q -B gh-pages "$WT" "$LIVE"     # behind origin: move it up
  else
    die "local gh-pages and origin/gh-pages have diverged: settle that by hand first"
  fi
elif [ -n "$LIVE" ]; then
  git worktree add -q -b gh-pages "$WT" "$LIVE"
else
  git worktree add -q --orphan -b gh-pages "$WT"
fi
find "$WT" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -a "$OUT/." "$WT"
git -C "$WT" add -A -f
if git -C "$WT" diff --cached --quiet; then
  echo "gh-pages: no change"
else
  git -C "$WT" commit -q -m "Publish NB3 Studio from $SHORT ($NAME)"
fi
git log --oneline -1 gh-pages
if ((PUSH)); then
  git push -u origin gh-pages
else
  echo "not pushed; run again with --push to publish"
fi
