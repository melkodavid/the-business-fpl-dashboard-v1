# Archive

FPL's feeds only show today's value of most things. Each build saves what would
otherwise be lost, one folder per season. Pages don't read these files directly;
the build does, and they're raw material for future features. Written by `scripts/archive/archive.js`.

| Where | What | When |
|---|---|---|
| `daily/` | every player's status, injury news, expected points, set-piece order, classic transfers, who owns them; waiver order | once a day |
| `deadline/` | the same picture, as late as possible before line-ups lock | within 12 hours of each deadline |
| `projections/` | each squad player's expected points before the deadline, for GW6 to GW12 of 26/27 | recovered once from the site's history |
| `odds/` | win odds for the gameweek's matches | each build, when they change |
| `live/` | scores every five minutes during matches | needs the recorder switched on (scripts/predictions/SETUP.md) |
| `transactions.json`, `trades.json` | every waiver claim (won and lost), free-agent move and trade | each build |
| `draft.json` | the original draft, never overwritten | once |
| `season.json` | managers, every head-to-head result, the table, clubs, gameweek dates | each build |
| `players.json` | which player each number meant this season (FPL reshuffles them every year) | each build |
| `gameweeks/` | everyone's lineups and every player's points, week by week | when a gameweek finishes |
| `pages/` | a copy of each stats page and recap, as it last stood | each build |

The last four are written by `scripts/archive/seasonRecord.js`; `loadSeason()`
there reads a saved season back in the shape the stats code expects, so any stat
(including new ones) can be worked out for a past season. A saved record is never
replaced by a smaller one. Don't delete these folders: nothing in them can be
fetched again.
