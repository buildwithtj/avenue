# Deployment and operations

Owner of: environments, configuration, build/release, monitoring, recovery, ownership. Facts below are **reported or locally verified, never inferred from files**; the tenant itself was last observed through the developer's signed-in browser on 11–13 Nov 2026 ([evidence/](evidence/)).

## Environments

| Environment | What is there | Evidence |
|---|---|---|
| Microsoft tenant (domain `poweredbyavenue.com`; SharePoint host `bstreethq.sharepoint.com`) | Owned by B Street HQ. Accounts by role: `admin@` (B Street admin, Samia), `developer@` (Power BI Pro), `automations@` (Power Automate Premium; owns flows and connections; owner of the Avenue site). Passwords are not in the repository. | call 11 Nov; evidence/day2 |
| Site `https://bstreethq.sharepoint.com/sites/Avenue` | Team site without a Microsoft 365 group, created 11 Nov by the developer on instruction ("no test site"). 20 lists/libraries, 3 Avenue groups. | evidence/day2; read back 13 Nov |
| Power Platform | Default environment "B Street HQ (default)". **No Dataverse, so no Solutions**: flows and the app are unmanaged and not exportable as a solution. | evidence/day2, ARCHITECTURE |
| Staff app | "Avenue Staff Console", saved, **not published or shared**. | evidence/day7-8 |
| Member portal | Package builds locally; **not uploaded to any app catalog, not on a page**. | no deployment evidence |
| Stripe, Swift Sensors, host | Nothing configured. | — |

There is **no separate development, test and production split**. Tests run on the real site using `gaptest-` ids and explicit cleanup. Practice, staging and production configuration must stay separate once an environment split exists (needs an admin).

## Configuration

`.env.example` holds placeholders only (tenant domain for local work). Facility settings (`EntryGraceMinutes`, `ExitGraceMinutes` = 15 [PROPOSED], `StaffAlertEmail`) live in `AvenueFacilities` and are edited on the staff Settings screen. `StaffAlertEmail` is **empty**, so staff e-mails are skipped. Secrets: none are used locally; the production secret store is UNKNOWN (Q-01).

## Build and verify (commands run on 13 Nov 2026)

| Command (from repo root) | Result |
|---|---|
| `cd apps/member-spfx && npm run build` (Node 22; on this Mac `PATH="$HOME/.nvm/versions/node/v22.23.2/bin:$PATH"`) | lint, 47 Jest tests passed, package built, exit 0 |
| `cd apps/billing-core && node --test` | 9 passed |
| `node schema/check.mjs` | OK: 20 lists, 157 fields |
| `cd apps/staff-powerapps && python3 gen.py` | writes `screens/*.pa.yaml` (parse-checked); pasted into Studio by hand |

No CI exists and the folder is **not a git repository**.

## Staging member portal (separate package beside the live one)
The client reviews changes on a STAGING portal; the live portal is never edited for review. One source tree builds both (developer decision 24 Nov 2026).
- **Live:** `cd apps/member-spfx && npm run build` gives `sharepoint/solution/member-spfx.sppkg` (solution "Avenue member portal", id `6a7c7ab4-da56-4cca-b6eb-8f52994dbe6f`, web part id `b292e3a9-7ad0-45e8-a4a3-20c131737313`). Same behaviour as staging since 2 Dec 2026.
- **Staging:** `cd apps/member-spfx && npm run build:staging` (runs `scripts/build-staging.mjs`) gives `sharepoint/solution/member-spfx-staging.sppkg`: solution "Avenue member portal (staging)", id `d5270044-328c-4f85-a99d-5e985562c6a9`, feature id `3536ace4-8cb5-41b7-b17b-a190ea119886`, web part "Avenue Portal (Staging)" id `b7cbec8a-2b76-4c3d-82ce-a8a3448b8e4f`, alias `AvenuePortalStagingWebPart`, version 1.0.0.0. The script rewrites `config/package-solution.json` and the web part manifest only for the build and restores both afterwards (also on failure), so the two packages never collide in the tenant app catalog.
- Never build while `npm start` runs. Neither command uploads or deploys anything. Staging upload: same catalog steps as live, with the staging file; add the staging app only to the staging site.

## Branches and release model (since 2 Dec 2026)
- Branches on GitHub (buildwithtj/avenue): `staging` = all work (code, docs, tooling, test and seed scripts, agent notes); `live` = what is deployed on the live page, **product files only**; `main` (default branch) = always equal to `live`.
- Flow: **staging → test → release script → PR into live → deploy live → tag → PR live → main.**
  1. Work and commit on `staging`; build with `npm run build:staging`, deploy to the staging entry, test on the staging page.
  2. Raise the live version in `apps/member-spfx/config/package-solution.json` AND `package.json` on `staging` (the component manifest version comes from `package.json`; the auto-update check needs it to go up).
  3. `scripts/release-live.sh <empty dir>` builds the release tree from the committed staging HEAD: only the paths in `scripts/live-allowlist.txt`, with the cleaned client copies in `scripts/live/` (README, docs, CI, flow doc) laid over them, and without the `build:staging` npm script. It refuses forbidden paths or content (CLAUDE.md, AGENTS.md, `.claude/`, `.private/`, references, seed/snapshot/test kits, `*.sppkg`, keys, named tenant test accounts, `gaptest`/`demo-` outside the files listed as `markers-ok`) and runs the secret scan. It warns when a staging doc changed after its cleaned copy: update `scripts/live/` then.
  4. Run every build and test inside that tree (portal `npm ci && npm run build`, `node --test` in billing-core, sensors-core, domain-core, integration-host, `node schema/check.mjs`, `node --test schema/invariants.test.mjs`, staff `python3 gen.py && python3 check.py`).
  5. Branch `release/<date>` from `live` (use a separate `git worktree`), replace its whole tree with the release tree (files dropped from the allowlist are deleted on live), commit, push, open PR `release/<date>` → `live`; CI must pass; merge.
  6. Deploy live from `live`: `npm run build`, upload `member-spfx.sppkg` to the tenant App Catalog (overwrite), Deploy, check the live page.
  7. Tag `live-x.y.z.w` on `live`.
  8. Open PR `live` → `main` and merge, so `main` == `live`.
  `staging` is never merged into `live` directly (that would carry internal files). `scripts/release-live.sh`, the allowlist and `scripts/live/` exist only on `staging`.
- Live and staging builds behave the same: `build-staging.mjs` changes only identity (solution/feature/web part ids, names, version). Behaviour flags (`MOCK_PAYMENTS` false, `SUPPORT_ATTACHMENTS_ENABLED` true) are source defaults.
- **No cache clearing needed after a deploy.** SharePoint's own service worker (`/_layouts/15/odspserviceworkerproxy.aspx`, tenant-wide, not ours) keeps serving the page with the old manifest for a few minutes after a deploy (measured about 4 minutes on 2 Dec). From 2.24 on, the portal checks on every load (`src/avenue/freshness.ts`): it asks the site's component registry (`/_api/web/GetClientSideComponentsById`, no-store) for its own web part's version; when the registry's version is higher than the running one it unregisters the worker, deletes the origin's caches and reloads, at most once a minute per tab (no loop, never toward an older version). A member gets the new version on first open or after one automatic reload. A browser that still runs a build older than 2.24 has no check and shows the old build until SharePoint's worker catches up.
- Live rollback: in the App Catalog restore the previous file version by label (`GetFileByServerRelativeUrl('/sites/appcatalog/AppCatalog/member-spfx.sppkg')/versions/restoreByLabel('<label>')`), then Deploy again.

## Release procedure (manual, current)

1. **Schema:** edit `schema/lists.v2.json`, run `node schema/check.mjs`, then apply to the site with `schema/reconcile.browser.js` (dry run first; additive; read back with a second dry run). `schema/provision.mjs` (m365 CLI) has never been run against the tenant.
2. **Flows:** edit in the Power Automate designer; copy the exact expressions into [../flows/expressions.md](../flows/expressions.md); array inputs must be pure `@expr` (not `@{expr}`). Save, then live-test.
3. **Staff app:** regenerate YAML, paste each screen in Studio (Classic controls), add new data sources, check the app checker, save. Publishing/sharing needs licence confirmation (L-20, Q-15).
4. **Portal:** `npm run build`; upload `sharepoint/solution/member-spfx.sppkg` to a site-collection or tenant app catalog and add the web part to a page — **blocked on admin rights** (app catalog, guest sharing). See [../apps/member-spfx/README.md](../apps/member-spfx/README.md).
5. **Evidence:** record what was tested, as which account, in [evidence/](evidence/) and [STATUS.md](STATUS.md).

## Rollback

Schema is additive: unused fields can stay. Flows: turn off, or restore a previous version from the flow's version history (not exercised). Staff app: restore a previous version in Studio. Test data: move explicit item ids to the SharePoint recycle bin (never bulk deletes). Portal: remove the web part, retract the package. Member deactivation: deactivate, never delete members (recycling a member row before the membership-card flow had run caused a temporary trigger error on 12 Nov).

## Monitoring and recovery

Monitoring: **none configured** (no run-failure alerts; needs a mailbox decision). Run history is checked by hand. Backup and recovery targets: UNKNOWN (Q-14). The SharePoint recycle bin is the only restore path used so far; retention behaviour is not verified.

## Ownership

Flows and connections are owned by one account (`automations@`); co-owners and a service account/principal are an admin task. Tenant, app catalog, guest settings and licences belong to B Street. Handover to a client-owned set-up is not designed (REL-02).

## Admin work that blocks verification

App catalog access; external sharing for the site; three or more test identities (two unrelated guest members, staff, owner); licence confirmation for staff and flows; Entra rights for the developer (L-28). Until then privacy tests P1–P9 in [DAY2_RUNBOOK.md](DAY2_RUNBOOK.md) are **not run**.
