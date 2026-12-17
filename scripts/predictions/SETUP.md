# Weekly predictions — one-time setup (about 5 minutes)

The website is static, so it needs one shared place to keep everyone's picks.
A free Google Sheet with a small script attached does the job. Nobody who plays
needs a Google account — only whoever sets this up.

1. Go to <https://sheets.new> and name the sheet "The Business predictions".
2. **Extensions → Apps Script**. Delete whatever is in the editor and paste in
   the whole of `Code.gs` (this folder). Click the save icon.
3. **Deploy → New deployment**. Click the gear next to "Select type" and choose
   **Web app**, then set:
   - *Execute as:* **Me**
   - *Who has access:* **Anyone**
4. Click **Deploy**, approve the permissions prompt (it's your own script — if
   Google warns it's unverified, choose *Advanced → Go to … (unsafe)*), and copy
   the **Web app URL** (it ends in `/exec`).
5. Put that URL in `data/predictions-config.json`:

   ```json
   { "endpoint": "https://script.google.com/macros/s/…/exec" }
   ```

   Commit and push. The Predictions page switches on by itself.

## Good to know

- Picks close at each gameweek's official deadline, checked by the script, not
  the browser. Others' picks stay hidden until then, so nobody can copy.
- The sheet is the master record; the site's hourly refresh copies revealed
  picks into `data/predictions.json`, so they're also backed up in git.
- If you change `Code.gs` later: **Deploy → Manage deployments → ✏️ → Version:
  New version → Deploy** (the URL stays the same).
- There are no passwords: anyone can submit under any name before the deadline.
  It's meant for friends. If it ever gets abused, you can delete rows in the
  sheet by hand.

## Live scores (same script)

The site's **Live** page reads the gameweek through this same script, because
the official Draft API won't let a web page read it directly. Nothing to set
up beyond keeping `Code.gs` current. After pasting in a newer `Code.gs`:

**Deploy → Manage deployments → ✏️ (edit) → Version: New version → Deploy.**

The URL stays the same, so `data/predictions-config.json` doesn't change.
Until that's done, the Live page says the script "needs its live-scores update".

To check it's working, open your `/exec` URL with `?action=live` on the end.
You should see a page of JSON starting with `{"ok":true,"gw":…`.

## Premier League results (same script)

The Predictions page has a second tab where everyone calls Home / Draw / Away
on the real Premier League fixtures. Those picks go into the same sheet, with
fixtures named `pl123` (the official fixture id), and lock at the same
gameweek deadline. Nothing new to set up — just redeploy after pasting in the
newer `Code.gs`:

**Deploy → Manage deployments → ✏️ (edit) → Version: New version → Deploy.**

Until that's done, saving Premier League picks says the script "needs its
Premier League update". League picks keep working either way.

## Tickets (suggestion box, same script)

The site's **Tickets** page lets anyone file an idea, a bug report or a banter
request, and "me too" other people's tickets. Each ticket is a row in a
**Tickets** tab that the script creates in this sheet the first time someone
files one. To use it as your to-do list:

- Pick a ticket's **status** from the dropdown in that column: `New`,
  `Planned`, `In progress`, `Done`, `Won't do`. The site shows it as a pill and a
  four-step tracker on the ticket. (Dropdown missing on old rows? Run
  `setUpTicketDropdown` once from the editor.)
- Type into the **reply** column and it appears on the ticket as
  "From the commissioner".
- You get an email for every new ticket. To turn that off, set
  `NOTIFY_ON_NEW_TICKET = false` near the Tickets section of `Code.gs`.

After pasting in the new `Code.gs`, redeploy as above (**Deploy → Manage
deployments → ✏️ → New version → Deploy**). Google will ask you to approve one
new permission, **"Send email as you"**, which is for the new-ticket emails.
To check it worked, open your `/exec` URL with `?action=tickets` on the end.
You should see `{"ok":true,"tickets":[]}`.

## Live recorder (same script)

FPL doesn't keep a record of how a gameweek unfolded, so the script can write
the live scores down every five minutes while matches are on. They go in a
**LiveLog** tab, and the site's build copies them into `data/archive`.

To switch it on, after pasting in the new `Code.gs` and saving it:

1. In the script editor, pick **startRecording** in the function list at the
   top (next to Debug) and press **Run**. Google asks you to approve one new
   permission: letting the script run on a timer when you're not there.
2. Redeploy as usual: **Deploy → Manage deployments → ✏️ → New version → Deploy.**

To switch it off, run **stopRecording** the same way. Old rows in the LiveLog
tab can be deleted once the gameweek shows up in `data/archive`.
