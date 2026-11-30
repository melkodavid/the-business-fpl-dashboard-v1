# Archive

FPL's feeds only show today's value of most things. Each build saves what would
otherwise be lost, one folder per season. No page reads these files; they're
raw material for future features. Written by `scripts/archive/archive.js`.

| Where | What | When |
|---|---|---|
| `daily/` | every player's status, injury news, expected points, set-piece order, classic transfers, who owns them; waiver order | once a day |
| `deadline/` | the same picture, as late as possible before line-ups lock | within 12 hours of each deadline |
| `odds/` | win odds for the gameweek's matches | each build, when they change |
| `live/` | scores every five minutes during matches | needs the recorder switched on (scripts/predictions/SETUP.md) |
| `transactions.json`, `trades.json` | every waiver claim (won and lost), free-agent move and trade | each build |
| `draft.json` | the original draft, never overwritten | once |
