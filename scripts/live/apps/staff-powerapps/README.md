# Staff console (Power Apps canvas)

"Avenue Staff Console" is the Flavors staff and owner app: dashboard, booking requests and approvals, schedule, book on a member's behalf, members and applicants, compliance, check-ins and checklists, notices, support, events, storage, sensors, payments, reports, settings (facility rules and switches) and data admin.

Every screen is generated. `gen.py` holds the design tokens, the responsive layout engine (`responsive.py`, phone < 600, tablet 600–1023, desktop ≥ 1024) and the screen builders (`v2conv.py`, `gen_modules.py`), and writes one Power Apps YAML file per screen into `screens/`. `release.py` limits the screens to the modules listed in `../../release/release.json`.

## Generate and check

```sh
python3 gen.py      # writes screens/*.pa.yaml (screens outside the release are removed)
python3 check.py    # validates the YAML: controls, functions, styles, text fit, touch wording
```

`check.py` must pass before anything is pasted.

## Paste a screen into Studio

The app is unmanaged (no Dataverse), so screens are pasted by hand:

1. Run both commands above; copy the file: `LC_ALL=en_US.UTF-8 pbcopy < screens/<file>.pa.yaml`.
2. In Studio, find the screen's root container in the tree, check the breadcrumb names the screen you are replacing, then select all and delete on that screen only.
3. Click the empty canvas and paste. Wait for Studio to finish.
4. Add any new SharePoint data sources the screen uses (the Avenue lists on `/sites/Avenue`).
5. Save after each screen. Run the App checker (no errors), preview at desktop, tablet and phone width, then publish once.

Control names are unique across the app: clear a screen before pasting its replacement. Use `Classic/*` controls as generated. Close other Studio sessions first; a second session makes the first read-only. Rollback: restore the previous published version in Studio.

## Security

The app hides or disables controls a user may not use; that is convenience, not enforcement. What staff and the owner can change is decided by SharePoint list permissions and by the flows.
