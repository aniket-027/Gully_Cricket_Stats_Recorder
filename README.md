# Gully Cricket Stats

A lightweight, mobile-first static website for tracking our friend group's weekly 4-over gully cricket matches. No backend, no database, and no build tools — everything is computed live in the browser from a single `data/matches.json` file.

## Features
- **All-Time Leaderboards & Group Totals:** Sortable batting and bowling leaderboards (tap any column header to sort by Runs, Strike Rate, 6s, Wickets, Economy, etc.) plus combined squad totals.
- **Fantasy Points System & Leaderboard:** Automatic fantasy scoring across batting, bowling, fielding, and participation, with a dedicated Fantasy tab and auto-calculated **Player of the Match** awards on every scorecard.
- **Matches & Daily Series Scoreboard:** Matches grouped by date (newest first) with head-to-head daily series tallies (e.g., `3 – 2`) and full clickable scorecards.
- **Player Profiles:** Tap any player's name anywhere on the site to view their full career batting, bowling, fielding, and fantasy stat tiles.
- **Yearly Wrap (Whole Group & Individual):** Pick any year to view a squad-wide season recap (MVP, season awards, biggest rivalry, dream duo) or an individual player wrap (cricket personality, best day, nemesis/bunny rivalries, matchup stats, and lucky charm teammate).
- **Sunlight-Ready Dark Theme:** High-contrast design built for checking scores outdoors on mobile phones.

## Project Structure
```text
gully-cricket/
├── index.html          # App shell & navigation
├── css/
│   └── style.css       # High-contrast mobile-first dark theme
├── js/
│   ├── stats.js        # Live stats, fantasy points, series & wrap engine
│   └── app.js          # UI rendering, sorting & hash router
├── data/
│   └── matches.json    # Single source of truth for all match data
└── README.md
