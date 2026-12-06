/**
 * UI & Hash Router for Gully Cricket Stats.
 */
(() => {
  const appEl = document.getElementById("app");
  let matchesData = [];
  let cachedStats = null;
  let showFantasyColumn = false;

  // Escape HTML to prevent injection from player/team names
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function playerLink(name) {
    return `<a class="player-link" href="#player/${encodeURIComponent(name)}">${esc(name)}</a>`;
  }

  function formatDateReadable(dateStr) {
    const parts = String(dateStr).split("-");
    if (parts.length !== 3) return dateStr;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function formatDismissal(bat) {
    if (!bat.out) return "not out";
    const d = bat.dismissal;
    if (!d) return "out";
    switch (d.type) {
      case "caught":
        return `c ${d.fielder || "?"} b ${d.bowler || "?"}`;
      case "bowled":
        return `b ${d.bowler || "?"}`;
      case "lbw":
        return `lbw b ${d.bowler || "?"}`;
      case "stumped":
        return `st ${d.fielder || "?"} b ${d.bowler || "?"}`;
      case "runout":
        return d.fielder ? `run out (${d.fielder})` : "run out";
      case "hitwicket":
        return `hit wicket b ${d.bowler || "?"}`;
      default:
        return d.type || "out";
    }
  }

  function updateNavHighlight(route) {
    document.querySelectorAll(".nav-link").forEach((link) => {
      const target = link.getAttribute("data-route");
      const isMatch =
        target === route || (target === "matches" && route === "match");
      link.classList.toggle("active", isMatch);
    });
  }

  /* ==========================
     VIEW 1: HOME / LEADERBOARD
     ========================== */
  function renderLeaderboard() {
    updateNavHighlight("leaderboard");
    const { groupTotals, battingLeaderboard, bowlingLeaderboard } = cachedStats;

    const batRows = battingLeaderboard
      .map(
        (p) => `
        <tr>
          <td>${playerLink(p.name)}</td>
          <td>${p.battingInnings}</td>
          <td class="num-strong">${p.runs}</td>
          <td>${esc(p.highestScoreDisplay)}</td>
          <td>${esc(p.battingAvg)}</td>
          <td>${esc(p.strikeRate)}</td>
          <td>${p.fours}</td>
          <td>${p.sixes}</td>
        </tr>`
      )
      .join("");

    const bowlRows = bowlingLeaderboard
      .map(
        (p) => `
        <tr>
          <td>${playerLink(p.name)}</td>
          <td>${p.bowlingInnings}</td>
          <td>${esc(p.oversDisplay)}</td>
          <td>${p.runsConceded}</td>
          <td class="num-strong">${p.wickets}</td>
          <td>${esc(p.economy)}</td>
          <td>${esc(p.bestBowlingDisplay)}</td>
        </tr>`
      )
      .join("");

    appEl.innerHTML = `
      <h1 class="page-title">All-Time Leaderboard</h1>
      <p class="page-subtitle">Tap any player's name to view their full profile.</p>

      <h2 class="section-heading">Group Totals</h2>
      <div class="tile-grid">
        <div class="stat-tile"><span class="tile-value">${groupTotals.totalRuns}</span><span class="tile-label">Total Runs</span></div>
        <div class="stat-tile"><span class="tile-value">${groupTotals.totalWickets}</span><span class="tile-label">Total Wickets</span></div>
        <div class="stat-tile"><span class="tile-value">${groupTotals.totalSixes}</span><span class="tile-label">Total Sixes</span></div>
        <div class="stat-tile"><span class="tile-value">${groupTotals.totalCatches}</span><span class="tile-label">Total Catches</span></div>
        <div class="stat-tile"><span class="tile-value">${groupTotals.totalMatches}</span><span class="tile-label">Matches Played</span></div>
        <div class="stat-tile"><span class="tile-value">${groupTotals.totalDays}</span><span class="tile-label">Days Played</span></div>
      </div>

      <h2 class="section-heading">Batting Leaderboard</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Inn</th>
              <th>Runs</th>
              <th>HS</th>
              <th>Avg</th>
              <th>SR</th>
              <th>4s</th>
              <th>6s</th>
            </tr>
          </thead>
          <tbody>
            ${batRows || `<tr><td colspan="8">No batting records yet.</td></tr>`}
          </tbody>
        </table>
      </div>

      <h2 class="section-heading">Bowling Leaderboard</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Inn</th>
              <th>Overs</th>
              <th>Runs</th>
              <th>Wkts</th>
              <th>Econ</th>
              <th>Best</th>
            </tr>
          </thead>
          <tbody>
            ${bowlRows || `<tr><td colspan="7">No bowling records yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  /* ==========================
     VIEW 2: MATCHES LIST
     ========================== */
  function renderMatches() {
    updateNavHighlight("matches");

    const grouped = {};
    matchesData.forEach((m) => {
      if (!grouped[m.date]) grouped[m.date] = [];
      grouped[m.date].push(m);
    });

    const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

    const groupsHtml = sortedDates
      .map((date) => {
        const dayMatches = grouped[date];
        const cards = dayMatches
          .map((m, idx) => {
            const inn1 = m.innings && m.innings[0];
            const inn2 = m.innings && m.innings[1];
            const scoreLine =
              inn1 && inn2
                ? `${esc(inn1.team)} ${inn1.runs}/${inn1.wickets} (${inn1.overs} ov) &bull; ${esc(inn2.team)} ${inn2.runs}/${inn2.wickets} (${inn2.overs} ov)`
                : "";
            return `
              <a class="match-card" href="#match/${encodeURIComponent(m.id)}">
                <div class="match-card-title">
                  Match ${idx + 1}: ${esc(m.teamA.name)} vs ${esc(m.teamB.name)}
                </div>
                ${scoreLine ? `<div class="match-card-scores">${scoreLine}</div>` : ""}
                <div class="match-card-result">${esc(m.result)}</div>
              </a>`;
          })
          .join("");

        return `
          <section class="date-group">
            <h2 class="date-heading">${esc(formatDateReadable(date))} (${dayMatches.length} ${dayMatches.length === 1 ? "Match" : "Matches"})</h2>
            <div class="match-list">${cards}</div>
          </section>`;
      })
      .join("");

    appEl.innerHTML = `
      <h1 class="page-title">Matches</h1>
      <p class="page-subtitle">Grouped by match day, newest first. Tap a match for the full scorecard.</p>
      ${groupsHtml || `<div class="status-box"><p>No matches found in data/matches.json.</p></div>`}
    `;
  }

  /* ==========================
     VIEW 3: FULL SCORECARD
     ========================== */
  function renderScorecard(matchId) {
    updateNavHighlight("match");
    const match = matchesData.find((m) => m.id === matchId);

    if (!match) {
      appEl.innerHTML = `
        <a class="back-link" href="#matches">&larr; Back to Matches</a>
        <div class="status-box"><p>Match "${esc(matchId)}" not found.</p></div>
      `;
      return;
    }

    const fantasy = CricketStats.computeMatchFantasy(match);
    const potmLinks = fantasy.potm.map((name) => playerLink(name)).join(" &amp; ");

    const inningsHtml = (match.innings || [])
      .map((inn) => {
        const batRows = (inn.batting || [])
          .map((bat) => {
            const sr =
              bat.balls > 0 ? ((bat.runs / bat.balls) * 100).toFixed(1) : "-";
            const notOutMark = bat.out ? "" : "*";
            const fp = CricketStats.calcBattingFantasy(bat);
            return `
              <tr>
                <td>
                  ${playerLink(bat.player)}${notOutMark}
                  <span class="dismissal-note">${esc(formatDismissal(bat))}</span>
                </td>
                <td class="num-strong">${bat.runs}</td>
                <td>${bat.balls}</td>
                <td>${bat.fours}</td>
                <td>${bat.sixes}</td>
                <td>${sr}</td>
                ${showFantasyColumn ? `<td class="fp-col">${fp}</td>` : ""}
              </tr>`;
          })
          .join("");

        const bowlRows = (inn.bowling || [])
          .map((bw) => {
            const balls = CricketStats.oversToBalls(bw.overs);
            const econ =
              balls > 0 ? (bw.runs / (balls / 6)).toFixed(2) : "-";
            const fp = CricketStats.calcBowlingFantasy(bw);
            return `
              <tr>
                <td>${playerLink(bw.player)}</td>
                <td>${esc(bw.overs)}</td>
                <td>${bw.runs}</td>
                <td class="num-strong">${bw.wickets}</td>
                <td>${econ}</td>
                ${showFantasyColumn ? `<td class="fp-col">${fp}</td>` : ""}
              </tr>`;
          })
          .join("");

        return `
          <section>
            <div class="innings-header">
              <span class="innings-team">${esc(inn.team)}</span>
              <span class="innings-total">${inn.runs}/${inn.wickets} (${inn.overs} ov)</span>
            </div>

            <div class="subtable-title">Batting</div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Batter</th>
                    <th>R</th>
                    <th>B</th>
                    <th>4s</th>
                    <th>6s</th>
                    <th>SR</th>
                    ${showFantasyColumn ? `<th class="fp-col">FP (Bat)</th>` : ""}
                  </tr>
                </thead>
                <tbody>${batRows}</tbody>
              </table>
            </div>

            <div class="subtable-title">Bowling</div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Bowler</th>
                    <th>O</th>
                    <th>R</th>
                    <th>W</th>
                    <th>Econ</th>
                    ${showFantasyColumn ? `<th class="fp-col">FP (Bowl)</th>` : ""}
                  </tr>
                </thead>
                <tbody>${bowlRows}</tbody>
              </table>
            </div>
          </section>
        `;
      })
      .join("");

    // Full Match Fantasy Leaderboard (shown when Fantasy Points toggle is ON)
    let fantasySummaryHtml = "";
    if (showFantasyColumn) {
      const sortedFp = Object.values(fantasy.byPlayer).sort(
        (a, b) => b.total - a.total
      );
      const fpRows = sortedFp
        .map(
          (f) => `
          <tr>
            <td>${playerLink(f.player)}</td>
            <td>+${f.participation}</td>
            <td>${f.batting}</td>
            <td>${f.bowling}</td>
            <td>${f.fielding}</td>
            <td class="fp-col">${f.total}</td>
          </tr>`
        )
        .join("");

      fantasySummaryHtml = `
        <h2 class="section-heading">Match Fantasy Points Breakdown</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Player</th>
                <th>Base</th>
                <th>Bat</th>
                <th>Bowl</th>
                <th>Field</th>
                <th class="fp-col">Total</th>
              </tr>
            </thead>
            <tbody>${fpRows}</tbody>
          </table>
        </div>
      `;
    }

    appEl.innerHTML = `
      <a class="back-link" href="#matches">&larr; Back to Matches</a>
      <h1 class="page-title">${esc(match.teamA.name)} vs ${esc(match.teamB.name)}</h1>
      <p class="page-subtitle">${esc(formatDateReadable(match.date))} &bull; <strong>${esc(match.result)}</strong></p>

      <div class="potm-banner">
        <div>
          <div class="potm-label">Player of the Match</div>
          <div class="potm-names">${potmLinks}</div>
        </div>
        <div class="potm-pts">${fantasy.potmPoints} Fantasy Pts</div>
      </div>

      <div class="scorecard-controls">
        <label class="toggle-label">
          <input type="checkbox" id="toggleFantasy" ${showFantasyColumn ? "checked" : ""} />
          Show Fantasy Points
        </label>
      </div>

      ${inningsHtml}
      ${fantasySummaryHtml}
    `;

    document
      .getElementById("toggleFantasy")
      .addEventListener("change", (e) => {
        showFantasyColumn = e.target.checked;
        renderScorecard(matchId);
      });
  }

  /* ==========================
     VIEW 4: PLAYER PROFILE
     ========================== */
  function renderPlayer(playerName) {
    updateNavHighlight("");
    const p = cachedStats.players[playerName];

    if (!p) {
      appEl.innerHTML = `
        <a class="back-link" href="#leaderboard">&larr; Back to Leaderboard</a>
        <div class="status-box"><p>Player "${esc(playerName)}" not found.</p></div>
      `;
      return;
    }

    appEl.innerHTML = `
      <a class="back-link" href="#leaderboard">&larr; Back to Leaderboard</a>
      <h1 class="page-title">${esc(p.name)}</h1>
      <p class="page-subtitle">All-time career statistics</p>

      <div class="tile-grid">
        <div class="stat-tile highlight">
          <span class="tile-value">${p.fantasyPoints}</span>
          <span class="tile-label">All-Time Fantasy Pts</span>
        </div>
        <div class="stat-tile">
          <span class="tile-value">${p.matches}</span>
          <span class="tile-label">Matches</span>
        </div>
        <div class="stat-tile">
          <span class="tile-value">${p.potmCount}</span>
          <span class="tile-label">Player of Match</span>
        </div>
      </div>

      <h2 class="section-heading">Batting</h2>
      <div class="tile-grid tile-grid-4">
        <div class="stat-tile"><span class="tile-value">${p.runs}</span><span class="tile-label">Runs</span></div>
        <div class="stat-tile"><span class="tile-value">${esc(p.highestScoreDisplay)}</span><span class="tile-label">Highest Score</span></div>
        <div class="stat-tile"><span class="tile-value">${esc(p.battingAvg)}</span><span class="tile-label">Average</span></div>
        <div class="stat-tile"><span class="tile-value">${esc(p.strikeRate)}</span><span class="tile-label">Strike Rate</span></div>
        <div class="stat-tile"><span class="tile-value">${p.battingInnings}</span><span class="tile-label">Innings</span></div>
        <div class="stat-tile"><span class="tile-value">${p.notOuts}</span><span class="tile-label">Not Outs</span></div>
        <div class="stat-tile"><span class="tile-value">${p.fours}</span><span class="tile-label">Fours</span></div>
        <div class="stat-tile"><span class="tile-value">${p.sixes}</span><span class="tile-label">Sixes</span></div>
        <div class="stat-tile"><span class="tile-value">${p.matches}</span><span class="tile-label">Matches</span></div>
        <div class="stat-tile"><span class="tile-value">${p.ballsFaced}</span><span class="tile-label">Balls Faced</span></div>
        <div class="stat-tile"><span class="tile-value">${p.scores20}</span><span class="tile-label">20+ Scores</span></div>
        <div class="stat-tile"><span class="tile-value">${p.scores30}</span><span class="tile-label">30+ Scores</span></div>
        <div class="stat-tile"><span class="tile-value">${p.scores40}</span><span class="tile-label">40+ Scores</span></div>
        <div class="stat-tile"><span class="tile-value">${p.scores50}</span><span class="tile-label">50+ Scores</span></div>
      </div>

      <h2 class="section-heading">Bowling</h2>
      <div class="tile-grid tile-grid-4">
        <div class="stat-tile"><span class="tile-value">${esc(p.oversDisplay)}</span><span class="tile-label">Overs</span></div>
        <div class="stat-tile"><span class="tile-value">${p.runsConceded}</span><span class="tile-label">Runs Conceded</span></div>
        <div class="stat-tile"><span class="tile-value">${p.wickets}</span><span class="tile-label">Wickets</span></div>
        <div class="stat-tile"><span class="tile-value">${esc(p.bestBowlingDisplay)}</span><span class="tile-label">Best</span></div>
        <div class="stat-tile"><span class="tile-value">${esc(p.economy)}</span><span class="tile-label">Economy</span></div>
        <div class="stat-tile"><span class="tile-value">${esc(p.bowlingAvg)}</span><span class="tile-label">Average</span></div>
        <div class="stat-tile"><span class="tile-value">${esc(p.bowlingSR)}</span><span class="tile-label">Strike Rate</span></div>
        <div class="stat-tile"><span class="tile-value">${p.bowlingInnings}</span><span class="tile-label">Innings Bowled</span></div>
      </div>

      <h2 class="section-heading">Fielding</h2>
      <div class="tile-grid">
        <div class="stat-tile"><span class="tile-value">${p.catches}</span><span class="tile-label">Catches</span></div>
        <div class="stat-tile"><span class="tile-value">${p.runOuts}</span><span class="tile-label">Run Outs</span></div>
        <div class="stat-tile"><span class="tile-value">${p.stumpings}</span><span class="tile-label">Stumpings</span></div>
      </div>
    `;
  }

  /* ==========================
     VIEW 5: YEARLY WRAP
     ========================== */
  function renderWrap(selectedYear, selectedPlayer) {
    updateNavHighlight("wrap");

    const years = Array.from(
      new Set(matchesData.map((m) => (m.date || "").slice(0, 4)).filter(Boolean))
    ).sort((a, b) => b.localeCompare(a));

    if (years.length === 0) {
      appEl.innerHTML = `<div class="status-box"><p>No match dates available for Yearly Wrap.</p></div>`;
      return;
    }

    const year = selectedYear && years.includes(selectedYear) ? selectedYear : years[0];
    const yearMatches = matchesData.filter((m) => (m.date || "").startsWith(year));
    const yearStats = CricketStats.computeAllStats(yearMatches);
    const playersInYear = yearStats.playerList
      .map((p) => p.name)
      .sort((a, b) => a.localeCompare(b));

    const playerName =
      selectedPlayer && playersInYear.includes(selectedPlayer)
        ? selectedPlayer
        : playersInYear[0];

    const wrap = CricketStats.computeYearlyWrap(matchesData, year, playerName);

    const yearOptions = years
      .map((y) => `<option value="${esc(y)}" ${y === year ? "selected" : ""}>${esc(y)}</option>`)
      .join("");

    const playerOptions = playersInYear
      .map(
        (name) =>
          `<option value="${esc(name)}" ${name === playerName ? "selected" : ""}>${esc(name)}</option>`
      )
      .join("");

    const teammateText =
      wrap.topTeammate.count > 0
        ? `${wrap.topTeammate.names.join(", ")} (${wrap.topTeammate.count} ${wrap.topTeammate.count === 1 ? "match" : "matches"})`
        : "None recorded";

    const opponentText =
      wrap.topOpponent.count > 0
        ? `${wrap.topOpponent.names.join(", ")} (${wrap.topOpponent.count} ${wrap.topOpponent.count === 1 ? "match" : "matches"})`
        : "None recorded";

    const bestDayText = wrap.bestDay
      ? `On ${formatDateReadable(wrap.bestDay.date)}: ${wrap.bestDay.runs} runs, ${wrap.bestDay.wickets} wicket${wrap.bestDay.wickets === 1 ? "" : "s"}`
      : "No matches recorded";

    appEl.innerHTML = `
      <h1 class="page-title">${esc(year)} Yearly Wrap</h1>
      <p class="page-subtitle">Pick a year and player to see their season recap.</p>

      <div class="wrap-controls">
        <div class="control-group">
          <label for="wrapYear">Select Year</label>
          <select id="wrapYear">${yearOptions}</select>
        </div>
        <div class="control-group">
          <label for="wrapPlayer">Select Player</label>
          <select id="wrapPlayer">${playerOptions}</select>
        </div>
      </div>

      <div class="wrap-slides">
        <article class="wrap-slide">
          <div class="slide-step">Slide 1 of 8 &bull; The Squad in ${esc(year)}</div>
          <div class="slide-title">Group Activity</div>
          <div class="slide-big">${wrap.groupTotals.totalMatches} Matches</div>
          <p class="slide-text">Played across <strong>${wrap.groupTotals.totalDays}</strong> match day${wrap.groupTotals.totalDays === 1 ? "" : "s"} in ${esc(year)}.</p>
        </article>

        <article class="wrap-slide slide-gold">
          <div class="slide-step">Slide 2 of 8 &bull; ${esc(playerName)}'s Numbers</div>
          <div class="slide-title">Your ${esc(year)} Totals</div>
          <div class="slide-mini-grid">
            <div class="mini-box">
              <div class="mini-val">${wrap.player.runs}</div>
              <div class="mini-lbl">Runs</div>
            </div>
            <div class="mini-box">
              <div class="mini-val">${wrap.player.wickets}</div>
              <div class="mini-lbl">Wickets</div>
            </div>
            <div class="mini-box">
              <div class="mini-val">${wrap.player.catches}</div>
              <div class="mini-lbl">Catches</div>
            </div>
          </div>
        </article>

        <article class="wrap-slide slide-cyan">
          <div class="slide-step">Slide 3 of 8 &bull; Put in Perspective</div>
          <div class="slide-title">One-Person Army?</div>
          <p class="slide-text">${esc(wrap.funComparison)}</p>
          <p class="slide-subtext">Based on our average innings score of 55 runs.</p>
        </article>

        <article class="wrap-slide">
          <div class="slide-step">Slide 4 of 8 &bull; Peak Performance</div>
          <div class="slide-title">Your Single Best Day</div>
          <div class="slide-big">${esc(bestDayText)}</div>
          <p class="slide-subtext">Ranked by combined daily impact (runs + wickets &times; 10).</p>
        </article>

        <article class="wrap-slide slide-gold">
          <div class="slide-step">Slide 5 of 8 &bull; Boundary Check</div>
          <div class="slide-title">Signature Shot: ${esc(wrap.boundaryInfo.label)}</div>
          <div class="slide-big">${wrap.boundaryInfo.count} ${esc(wrap.boundaryInfo.type)}</div>
          <p class="slide-subtext">Fours: ${wrap.player.fours} &bull; Sixes: ${wrap.player.sixes}</p>
        </article>

        <article class="wrap-slide slide-cyan">
          <div class="slide-step">Slide 6 of 8 &bull; Season Archetype</div>
          <div class="slide-title">Your Cricket Personality</div>
          <div class="slide-big">${esc(wrap.personality.title)}</div>
          <p class="slide-text">${esc(wrap.personality.reason)}</p>
        </article>

        <article class="wrap-slide">
          <div class="slide-step">Slide 7 of 8 &bull; Friends &amp; Rivals</div>
          <div class="slide-title">Who You Shared the Pitch With</div>
          <p class="slide-text"><strong>Most Frequent Teammate:</strong> ${esc(teammateText)}</p>
          <p class="slide-text" style="margin-top:0.4rem;"><strong>Most Frequent Opponent:</strong> ${esc(opponentText)}</p>
        </article>

        <article class="wrap-slide slide-gold">
          <div class="slide-step">Slide 8 of 8 &bull; Group Highlights</div>
          <div class="slide-title">${esc(year)} Combined Squad Record</div>
          <div class="slide-mini-grid">
            <div class="mini-box">
              <div class="mini-val">${wrap.groupTotals.totalRuns}</div>
              <div class="mini-lbl">Runs</div>
            </div>
            <div class="mini-box">
              <div class="mini-val">${wrap.groupTotals.totalWickets}</div>
              <div class="mini-lbl">Wickets</div>
            </div>
            <div class="mini-box">
              <div class="mini-val">${wrap.groupTotals.totalSixes}</div>
              <div class="mini-lbl">Sixes</div>
            </div>
          </div>
          <p class="slide-subtext" style="margin-top:0.75rem;">
            Busiest match day: <strong>${esc(formatDateReadable(wrap.busiestDay.date))}</strong> (${wrap.busiestDay.count} ${wrap.busiestDay.count === 1 ? "match" : "matches"}).
          </p>
        </article>
      </div>
    `;

    document.getElementById("wrapYear").addEventListener("change", (e) => {
      renderWrap(e.target.value, null);
    });
    document.getElementById("wrapPlayer").addEventListener("change", (e) => {
      renderWrap(year, e.target.value);
    });
  }

  /* ==========================
     ROUTER & DATA LOADER
     ========================== */
  function route() {
    if (!cachedStats) return;
    const hash = window.location.hash || "#leaderboard";
    const [path, param] = hash.slice(1).split("/");

    if (path === "matches") {
      renderMatches();
    } else if (path === "match" && param) {
      renderScorecard(decodeURIComponent(param));
    } else if (path === "player" && param) {
      renderPlayer(decodeURIComponent(param));
    } else if (path === "wrap") {
      renderWrap();
    } else {
      renderLeaderboard();
    }
    window.scrollTo(0, 0);
  }

  function initWithData(data) {
    matchesData = Array.isArray(data) ? data : [];
    cachedStats = CricketStats.computeAllStats(matchesData);
    window.addEventListener("hashchange", route);
    route();
  }

  function showLocalFallback(errMsg) {
    appEl.innerHTML = `
      <div class="status-box">
        <h2 style="margin-bottom:0.5rem;">Open <code>data/matches.json</code></h2>
        <p style="color:var(--text-muted); font-size:0.92rem;">
          Your browser blocked automatic loading from local files (this works automatically on GitHub Pages).
          Select your <code>data/matches.json</code> file below to preview locally:
        </p>
        <input type="file" id="jsonFileInput" accept=".json" style="display:none;" />
        <button class="btn" id="pickJsonBtn">Choose data/matches.json</button>
        <p style="margin-top:0.75rem; font-size:0.78rem; color:var(--text-muted);">${esc(errMsg)}</p>
      </div>
    `;

    const fileInput = document.getElementById("jsonFileInput");
    document.getElementById("pickJsonBtn").addEventListener("click", () => {
      fileInput.click();
    });
    fileInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          initWithData(parsed);
        } catch (parseErr) {
          alert("Invalid JSON file: " + parseErr.message);
        }
      };
      reader.readAsText(file);
    });
  }

  // Fetch data/matches.json on load
  fetch("data/matches.json", { cache: "no-store" })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((data) => initWithData(data))
    .catch((err) => showLocalFallback(err.message));
})();
