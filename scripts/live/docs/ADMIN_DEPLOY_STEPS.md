# Admin steps: install the member portal

One-time steps for a SharePoint administrator (or Global Administrator), and the routine upload of a new version. Nothing here needs a password in a file or in chat.

## 0. Before you start
- Package: `apps/member-spfx/sharepoint/solution/member-spfx.sppkg` (solution "Avenue member portal", web part "Avenue member portal"), built from `live` with `cd apps/member-spfx && npm ci && npm run build` (Node 22).
- Target site: `https://bstreethq.sharepoint.com/sites/Avenue`. Facility ID: `flavors-hyattsville`.

## 1. App catalog (once)
The tenant app catalog is `https://bstreethq.sharepoint.com/sites/appcatalog`. If a tenant has none: SharePoint admin center → **More features → Apps → Open → Create a new app catalog site**, or a site-collection catalog with PowerShell:
`Connect-SPOService -Url https://bstreethq-admin.sharepoint.com`
`Add-SPOSiteCollectionAppCatalog -Site https://bstreethq.sharepoint.com/sites/Avenue`

## 2. Upload and deploy the package
1. Open the catalog's **Apps for SharePoint** library.
2. Upload `member-spfx.sppkg` (replace the existing file for a new version).
3. Choose **Deploy**.
4. Check: **Deployed: Yes**, **Valid app package: Yes**, and no pending "API access" request (the solution requests none).

## 3. Add the app to the Avenue site (once)
Site → **Site contents → New → App** → **Avenue member portal**; wait until it is installed.

## 4. Put the portal on a page (once)
1. Site → **New → Page** (Blank), name it **Member portal**, full-width section.
2. **+** → **Avenue member portal**.
3. Property pane: **Facility ID** = `flavors-hyattsville`; leave **Use demo data** off (demo data is only for demonstrations).
4. **Publish**. The page is `https://bstreethq.sharepoint.com/sites/Avenue/SitePages/Member-portal.aspx`.

## 5. Who can open it
- Members must be users of the site (members of the group Avenue Members). SharePoint permissions decide what each member can read, not the page.
- External members need guest (Entra B2B) access to the site.

## 6. Check it
1. Open the page on a laptop and on a phone browser (or the SharePoint mobile app) as a member.
2. Home loads; the bottom bar shows on a phone; **Book** opens the booking form; a booking request reaches the staff console within about a minute (the flow polls).

## 7. If something fails
| Symptom | Likely cause | What to do |
|---|---|---|
| Web part not in the picker | App not added to the site, or not deployed | Repeat steps 2–3; check "Deployed: Yes" |
| "This page is not set up yet" | Facility ID empty | Edit the web part, enter `flavors-hyattsville` |
| "Avenue could not load the facility" | No access to the lists, or wrong facility ID | Check the user is a site member; check the ID |
| Booking stays "being checked" | Flow polling | Wait a minute, refresh; check the flow's run history |
| Old version still shows | SharePoint's service worker | The portal reloads itself once when it sees a newer version; wait a few minutes |

## 8. Remove or roll back
- Roll back a version: restore the previous file version in the App Catalog by its label, then Deploy ([DEPLOYMENT_AND_OPERATIONS.md](DEPLOYMENT_AND_OPERATIONS.md#rollback)).
- Remove: take the web part off the page or unpublish the page; Site contents → the app → **Remove**.
