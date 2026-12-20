#!/bin/sh
# Fails unless <commit> is on <ref>. Any git error counts as a fail.
# Why: docs/decisions.md, the entry on releasing from main.
commit="${1:?usage: check-on-main.sh <commit> [ref]}"
ref="${2:-origin/main}"

if git merge-base --is-ancestor "$commit" "$ref"; then
  echo "$commit is on $ref"
  exit 0
fi
echo "::error::$commit is not on $ref, or $ref could not be read. Tag the commit that the merged pull request put on main."
exit 1
