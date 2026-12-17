# End of season checklist

**When:** after GW38 has finished (late May), and **before** FPL reopens for the
new season (usually June or July). Once FPL resets, this season's numbers can't
be fetched again.

## 1. Check this season was saved

- [ ] Pull the latest data, then count the saved gameweeks. It should say **38**
      (change `26-27` for later seasons).

```powershell
git -C "C:\Users\User\OneDrive\Desktop\fpl-draft-dashboard" pull
```

```powershell
(Get-ChildItem "C:\Users\User\OneDrive\Desktop\fpl-draft-dashboard\data\archive\26-27\gameweeks").Count
```

## 2. Back it up

- [ ] Make a zip of the whole site, including the season records.

```powershell
git -C "C:\Users\User\OneDrive\Desktop\fpl-draft-dashboard" archive --format=zip -o "$env:USERPROFILE\Desktop\TheBusiness-26-27.zip" HEAD
```

- [ ] Open the league's Google Sheet and **File → Download → Microsoft Excel**.
      Predictions, tickets and live logs live only in the sheet, not in the zip.
- [ ] Keep both files in **two** places (for example Google Drive and a USB
      stick), not just this laptop.

## 3. Keep the history pages right

- [ ] Add this season's final table and champion to `data/history-seasons.json`.
      Copy them from the last entry in `data/archive/26-27/pages/history.json`
      (`year`, `championKey`, `table`). The History page forgets the season
      without this, and next season's Cup byes are seeded from it.
- [ ] Note the Cup winner. The site only shows the Champion's Blazer for the
      current season's Cup, so ask for it to be carried over.

## 4. Reset for the new season

- [ ] In the Google Sheet, rename the **Predictions** tab (and **LiveLog**) to
      include the season, e.g. `Predictions 26-27`. Picks are filed by gameweek
      number only, so new ones would overwrite the old. Fresh tabs make
      themselves.
- [ ] Delete `data/cup.json`, and empty the `hold` and `manual` lists in
      `data/cup-draw.json`. Otherwise last season's draw is reused.
- [ ] Put the new league's ID in **both** `config.js` and
      `scripts/predictions/Code.gs` (`LEAGUE_ID`), then redeploy the script:
      **Deploy → Manage deployments → ✏️ → New version → Deploy**.
- [ ] Set the new Cup gameweeks (`CUP_ROUND_GWS` in `config.js`).
- [ ] Add new managers' colours and abbreviations to
      `data/manager-profiles.json`, and update `data/player-projections.json`
      for the new season's draft grades.
- [ ] Work through the rest of "Season rollover checklist" in `README.md`
      (manager name keys, lore entries, clearing `cache/`).

## Wanted before next season

- [ ] A Deep Stats tab for past seasons, reading from `data/archive/`.
- [ ] "FPL Season Wrapped", built from the same records.
