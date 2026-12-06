Gully Cricket Stats
A zero-dependency static website for tracking weekly 4-over gully cricket matches. All leaderboards, player profiles, fantasy points, Player of the Match awards, and Yearly Wraps are computed automatically in the browser from a single file: `data/matches.json`.
Testing on Your Computer
Put all files in one folder keeping the `css/`, `js/`, and `data/` subfolders intact.
Double-click `index.html`.
If your browser blocks reading local JSON files, click Choose data/matches.json and select the file from the `data/` folder. (Once hosted on GitHub Pages, it loads automatically with no button needed.)
Hosting Free on GitHub Pages (No Git Commands Needed)
Go to github.com and sign in (or create a free account).
Click the + icon in the top-right corner and select New repository.
Name it something like `gully-cricket`, keep it Public, and click Create repository.
On the new repository page, click uploading an existing file.
Drag and drop your `index.html`, `README.md`, and the `css`, `js`, and `data` folders straight into the upload box.
Wait for the files to finish uploading, then click the green Commit changes button at the bottom.
Click Settings (top tab) → Pages (left sidebar).
Under Build and deployment → Branch, select main, keep folder as / (root), and click Save.
Wait 1–2 minutes and refresh the page — GitHub will show your live website link (e.g., `https://yourusername.github.io/gully-cricket/`).
Adding New Matches After Sunday Games
Open your repository on GitHub and click `data/matches.json`.
Click the pencil icon (Edit this file) in the top-right corner of the file box.
Add a comma `,` after the closing `}` of the last match, paste your new match JSON object before the final `]`, and click Commit changes.
Your live site updates automatically within 1–2 minutes.
