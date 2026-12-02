#!/usr/bin/env bash
# Builds the LIVE release tree (product files only) from the committed staging HEAD. Staging only; never copied to live.
# Usage: scripts/release-live.sh <new-or-empty-output-dir>
# - takes exactly the tracked paths in scripts/live-allowlist.txt, then overlays scripts/live/** (cleaned docs, CI)
# - drops the staging-only "build:staging" npm script from apps/member-spfx/package.json
# - refuses (exit 1) if a forbidden path or content would be included; runs scripts/secret-scan.mjs on the tree
# It does not touch git branches. Next steps are printed at the end (docs/DEPLOYMENT_AND_OPERATIONS.md, release model).
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
OUT="${1:?usage: scripts/release-live.sh <output-dir>}"
LIST=scripts/live-allowlist.txt
fail() { echo "REFUSED: $*" >&2; exit 1; }

[ -z "$(git status --porcelain)" ] || echo "NOTE: uncommitted changes are not in the release (it is cut from HEAD $(git rev-parse --short HEAD))" >&2
mkdir -p "$OUT"; [ -z "$(ls -A "$OUT")" ] || fail "$OUT is not empty"
OUT="$(cd "$OUT" && pwd)"; TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

# 1. select tracked files by the allowlist ("dir/" = prefix, "!x" = exclude, "markers-ok x" = see step 4)
git ls-files > "$TMP/all"
awk 'NR==FNR { sub(/#.*/, ""); gsub(/^[ \t]+|[ \t]+$/, ""); if ($0 == "" || $0 ~ /^markers-ok /) next
               if (substr($0, 1, 1) == "!") ex[++ne] = substr($0, 2); else inc[++ni] = $0; next }
     function hit(f, p) { return (p ~ /\/$/) ? index(f, p) == 1 : f == p }
     { ok = 0; for (i = 1; i <= ni; i++) if (hit($0, inc[i])) ok = 1
       for (i = 1; i <= ne; i++) if (hit($0, ex[i])) ok = 0
       if (ok && index($0, "scripts/live/") != 1) print }' "$LIST" "$TMP/all" > "$TMP/files"
# every allowlist line must match something (catches typos and renamed files)
grep -Ev '^[[:space:]]*(#|$|markers-ok )' "$LIST" | sed 's/^!//' | while read -r p; do
  case "$p" in */) grep -q "^$p" "$TMP/all" ;; *) grep -qxF "$p" "$TMP/all" ;; esac || fail "allowlist entry matches no tracked file: $p"
done

# 2. export them (git archive keeps file modes), then the overlays
files=(); while IFS= read -r f; do files+=("$f"); done < "$TMP/files"
git archive --format=tar HEAD -- "${files[@]}" | tar -x -C "$OUT"
git ls-files scripts/live | while read -r f; do
  dest="${f#scripts/live/}"; grep -qxF "$dest" "$TMP/files" || fail "overlay $f has no allowlisted target $dest"
  git show "HEAD:$f" > "$OUT/$dest"
  # warn when the staging original changed after the cleaned copy was last updated
  [ "$(git log -1 --format=%ct -- "$dest")" -le "$(git log -1 --format=%ct -- "$f")" ] || echo "WARNING: $dest changed on staging after $f; review the cleaned copy" >&2
done

# 3. staging-only npm script
node -e 'const f=process.argv[1],fs=require("fs"),p=JSON.parse(fs.readFileSync(f,"utf8"));delete p.scripts["build:staging"];fs.writeFileSync(f,JSON.stringify(p,null,2)+"\n")' "$OUT/apps/member-spfx/package.json"

# 4. forbidden paths and content
cd "$OUT"; find . -type f | sed 's#^\./##' | sort > "$TMP/out"
bad="$(grep -E '(^|/)(CLAUDE|AGENTS)\.md$|^\.claude/|^\.private/|^references/|^design/|^workflow/|^docs/(archive|evidence|meetings|doubts)/|(^|/)\.env$|(^|/)\.env\.[^e]|\.(pem|key|pfx|p12|sppkg|docx|psd|ai|eps)$|HANDOFF|paste-checkpoint|snapshots/|seed|testkit|memberdemo|memberreset|build-staging|r[0-9]-before' "$TMP/out" || true)"
[ -z "$bad" ] || fail "forbidden paths:\n$bad"
grep -rIlE 'BEGIN [A-Z ]*PRIVATE KEY|(sk|rk|pk)_live_[A-Za-z0-9]{8,}' . && fail "secret-looking content (files above)"
grep -rIoiE '[a-z0-9._%+-]+@poweredbyavenue\.com' . | grep -viE ':automations(\+[a-z0-9]+)?@' && fail "named tenant accounts (only automations@ may appear)"
grep -rIlE 'gaptest-[A-Za-z0-9.-]*@|demo\.[a-z]+@example\.invalid' . && fail "test account addresses (files above)"
grep -rIlE 'CLAUDE\.md|AGENTS\.md|\.private/|\b[Cc]laude\b|\bCodex\b' . && fail "internal references (files above)"
grep -rIliE --include='*.md' 'tddadmin|gaptest-[a-z0-9-]*@' . && fail "test account named in docs (files above)"
sed -n 's/^markers-ok //p' "$ROOT/$LIST" | sed 's#^#./#' | sort > "$TMP/ok"
hits="$(grep -rIlE 'gaptest|demo-' . | sort | comm -23 - "$TMP/ok" || true)"
[ -z "$hits" ] || fail "gaptest/demo- markers outside markers-ok files:\n$hits"
node scripts/secret-scan.mjs >/dev/null || fail "secret scan"

# 5. links in docs that point at files not in the release become plain text
find . -name '*.md' -print0 | xargs -0 node -e '
  const fs = require("fs"), path = require("path");
  for (const f of process.argv.slice(1)) {
    const s = fs.readFileSync(f, "utf8");
    const t = s.replace(/\[([^\]]+)\]\(([^)#\s]+)(#[^)]*)?\)/g, (m, txt, href) =>
      /^[a-z]+:/i.test(href) || fs.existsSync(path.resolve(path.dirname(f), href)) ? m : txt);
    if (t !== s) fs.writeFileSync(f, t);
  }'

echo "OK: $(wc -l < "$TMP/out" | tr -d ' ') files from staging $(git -C "$ROOT" rev-parse --short HEAD) in $OUT"
echo "Next: run every build and test in $OUT; branch release/<date> from live; replace its tree with $OUT; commit; PR into live."
