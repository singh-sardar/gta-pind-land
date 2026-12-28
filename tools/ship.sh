#!/bin/bash
# npm run ship -- "message" ["trailer"]   tests, build, commit, push to main
# npm run release [minor|patch]           the same checks, then changelog, tag and push: GitHub builds the installers
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(git branch --show-current)" = main ] || { echo "Not on main"; exit 1; }
check() { npm test > /tmp/pind-ship.log 2>&1 && npx vite build >> /tmp/pind-ship.log 2>&1 || { tail -40 /tmp/pind-ship.log; echo "STOPPED: tests or build failed"; exit 1; }; }
if [ "$1" = release ]; then
  [ -z "$(git status --porcelain)" ] || { git status --short; echo "Commit first: npm run ship -- \"message\""; exit 1; }
  awk '/^## /{on=/^## Unreleased/;next} on&&/^- /{f=1} END{exit !f}' CHANGELOG.md || { echo "Write the changes under '## Unreleased' in CHANGELOG.md"; exit 1; }
  check
  v=$(npm version "${2:-minor}" --no-git-tag-version); v=${v#v}
  perl -pi -e "s/^## Unreleased.*/## Unreleased\n\n## $v · $(date +%F)/" CHANGELOG.md
  git commit -qam "v$v"; git tag -a "v$v" -m "v$v"; git push -q --follow-tags
  echo "OK v$v pushed: https://github.com/singh-sardar/gta-pind-land/actions"
else
  shift; [ $# -gt 0 ] || { echo "Message missing"; exit 1; }
  check
  a=(); for m in "$@"; do a+=(-m "$m"); done
  git add -A; git commit -q "${a[@]}"; git push -q
  echo "OK $(git log -1 --format='%h %s')"; git show --stat --format= HEAD | tail -1
fi
