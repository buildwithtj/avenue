# Paste list: admin CRUD (8 Dec 2026)

Status: generated, `python3 check.py` OK. NOT pasted, NOT published.

App: "Avenue Staff Console (Staging)" (2637a8df-0f29-435b-b4bf-c52a98fb3baf) ONLY. Never the client app 05e28a9d.

Screens (paste per UI_V2_RULES.md, Cmd+S after each):
1. `screens/checklist.pa.yaml` into Screen7 (root `sc_zq`)
2. `screens/crud1.pa.yaml` new Screen31 (`sc_zce1`)
3. `screens/crud2.pa.yaml` new Screen32 (`sc_zce2`)
4. `screens/crud3.pa.yaml` new Screen33 (`sc_zce3`)
5. `screens/more.pa.yaml` into Screen12 (`sc_zmor`)
Do not repaste Screen24.

Data sources to add if missing: AvenueCheckInSubmissions, AvenueEventRequests, AvenueStorageRequests, AvenueNoticeReads (and any the App checker flags).

Then: App checker (stop on formula errors), publish staging, Preview tests with `gaptest-` rows (checklist question and one other list: add, edit, deactivate/Remove, restore, double confirm, delete by explicit id one at a time), screenshots to the scratchpad `staff-ui/` folder.

Done so far: none of the above (blocked at Microsoft sign-in password prompt).
