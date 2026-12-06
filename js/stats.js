/**
 * Pure computation engine for Gully Cricket Stats.
 * Computes all career stats, match fantasy points, POTM, group totals, and Yearly Wrap live from matches.json.
 */
const CricketStats = (() => {
  /**
   * Convert cricket overs notation (e.g. 0.4 = 4 balls, 1 = 6 balls, 1.2 = 8 balls) to total balls.
   */
  function oversToBalls(overs) {
    if (overs === null || overs === undefined || isNaN(overs)) return 0;
    const str = String(overs);
    const parts = str.split(".");
    const whole = parseInt(parts[0], 10) || 0;
    const rem = parts[1] ? parseInt(parts[1][0], 10) || 0 : 0;
    return whole * 6 + rem;
  }

  /**
   * Convert total balls back into cricket overs string (e.g. 10 -> "1.4", 6 -> "1").
   */
  function ballsToOvers(balls) {
    const whole = Math.floor(balls / 6);
    const rem = balls % 6;
    return rem === 0 ? `${whole}` : `${whole}.${rem}`;
  }

  /**
   * Collect all unique players who appeared in a single match.
   */
  function getMatchPlayers(match) {
    const set = new Set();
    if (match.teamA && Array.isArray(match.teamA.players)) {
      match.teamA.players.forEach((p) => set.add(p));
    }
    if (match.teamB && Array.isArray(match.teamB.players)) {
      match.teamB.players.forEach((p) => set.add(p));
    }
    (match.innings || []).forEach((inn) => {
      (inn.batting || []).forEach((b) => {
        if (b.player) set.add(b.player);
        if (b.dismissal && b.dismissal.fielder) set.add(b.dismissal.fielder);
        if (b.dismissal && b.dismissal.bowler) set.add(b.dismissal.bowler);
      });
      (inn.bowling || []).forEach((bw) => {
        if (bw.player) set.add(bw.player);
      });
    });
    return Array.from(set);
  }

  /**
   * Batting fantasy points for one batting entry.
   */
  function calcBattingFantasy(bat) {
    const runs = bat.runs || 0;
    const balls = bat.balls || 0;
    const fours = bat.fours || 0;
    const sixes = bat.sixes || 0;

    let pts = runs;            // +1 per run
    pts += fours * 1;          // +1 bonus per four
    pts += sixes * 2;          // +2 bonus per six

    // Milestone bonus (highest tier only)
    if (runs >= 40) pts += 15;
    else if (runs >= 25) pts += 8;
    else if (runs >= 15) pts += 4;

    // Duck penalty: out, 0 runs, faced at least 1 ball
    if (bat.out && runs === 0 && balls >= 1) {
      pts -= 3;
    }

    // Strike rate bonus/penalty (only if balls >= 5)
    if (balls >= 5) {
      const sr = (runs / balls) * 100;
      if (sr >= 200) pts += 6;
      else if (sr >= 150) pts += 4;
      else if (sr >= 100) pts += 2;
      else if (sr < 50) pts -= 2;
    }

    return pts;
  }

  /**
   * Bowling fantasy points for one bowling entry.
   */
  function calcBowlingFantasy(bowl) {
    const wickets = bowl.wickets || 0;
    const runs = bowl.runs || 0;
    const balls = oversToBalls(bowl.overs);

    let pts = wickets * 25;    // +25 per wicket

    // Multi-wicket-over bonus (highest tier only)
    if (wickets >= 4) pts += 35;
    else if (wickets === 3) pts += 20;
    else if (wickets === 2) pts += 10;

    // Miserly over bonus: +8 if full over (>= 6 balls) and runs <= 4
    if (balls >= 6 && runs <= 4) {
      pts += 8;
    }

    // Economy bonus/penalty (if at least 1 ball bowled)
    if (balls > 0) {
      const econ = runs / (balls / 6);
      if (econ < 6) pts += 6;
      else if (econ < 10) pts += 4;
      else if (econ < 13) pts += 2;
      else if (econ < 16) pts += 0;
      else if (econ < 20) pts -= 2;
      else pts -= 4;
    }

    return pts;
  }

  /**
   * Compute full fantasy breakdown & Player(s) of the Match for a single match.
   */
  function computeMatchFantasy(match) {
    const players = getMatchPlayers(match);
    const map = {};

    players.forEach((name) => {
      map[name] = {
        player: name,
        participation: 4, // +4 flat points for appearing in the match
        batting: 0,
        bowling: 0,
        fielding: 0,
        total: 4
      };
    });

    (match.innings || []).forEach((inn) => {
      (inn.batting || []).forEach((bat) => {
        if (!map[bat.player]) {
          map[bat.player] = { player: bat.player, participation: 4, batting: 0, bowling: 0, fielding: 0, total: 4 };
        }
        const bPts = calcBattingFantasy(bat);
        map[bat.player].batting += bPts;

        // Fielding points from dismissals
        if (bat.out && bat.dismissal && bat.dismissal.fielder) {
          const fielder = bat.dismissal.fielder;
          const type = bat.dismissal.type;
          if (!map[fielder]) {
            map[fielder] = { player: fielder, participation: 4, batting: 0, bowling: 0, fielding: 0, total: 4 };
          }
          if (type === "caught") map[fielder].fielding += 8;
          else if (type === "runout") map[fielder].fielding += 10;
          else if (type === "stumped") map[fielder].fielding += 10;
        }
      });

      (inn.bowling || []).forEach((bowl) => {
        if (!map[bowl.player]) {
          map[bowl.player] = { player: bowl.player, participation: 4, batting: 0, bowling: 0, fielding: 0, total: 4 };
        }
        const bwPts = calcBowlingFantasy(bowl);
        map[bowl.player].bowling += bwPts;
      });
    });

    let maxPts = -Infinity;
    Object.values(map).forEach((entry) => {
      entry.total = entry.participation + entry.batting + entry.bowling + entry.fielding;
      if (entry.total > maxPts) maxPts = entry.total;
    });

    const potm = Object.values(map)
      .filter((e) => e.total === maxPts)
      .map((e) => e.player);

    return { byPlayer: map, potm, potmPoints: maxPts === -Infinity ? 0 : maxPts };
  }

  /**
   * Compare two bowling spells (wickets desc, runs asc). Returns true if a is better than b.
   */
  function isBetterBowling(a, b) {
    if (!b) return true;
    if (a.wickets !== b.wickets) return a.wickets > b.wickets;
    return a.runs < b.runs;
  }

  /**
   * Compute aggregated career/subset stats for all players and group totals across a list of matches.
   */
  function computeAllStats(matches) {
    const players = {};
    const dates = new Set();

    function ensurePlayer(name) {
      if (!players[name]) {
        players[name] = {
          name,
          matches: 0,
          // Batting
          battingInnings: 0,
          notOuts: 0,
          dismissals: 0,
          runs: 0,
          ballsFaced: 0,
          fours: 0,
          sixes: 0,
          highestScore: 0,
          highestScoreNotOut: false,
          hasBatted: false,
          scores20: 0,
          scores30: 0,
          scores40: 0,
          scores50: 0,
          // Bowling
          bowlingInnings: 0,
          ballsBowled: 0,
          runsConceded: 0,
          wickets: 0,
          bestBowling: null, // { wickets, runs }
          // Fielding
          catches: 0,
          runOuts: 0,
          stumpings: 0,
          // Fantasy
          fantasyPoints: 0,
          potmCount: 0
        };
      }
      return players[name];
    }

    matches.forEach((match) => {
      if (match.date) dates.add(match.date);

      const matchPlayers = getMatchPlayers(match);
      matchPlayers.forEach((name) => {
        ensurePlayer(name).matches += 1;
      });

      const fantasy = computeMatchFantasy(match);
      Object.values(fantasy.byPlayer).forEach((fp) => {
        ensurePlayer(fp.player).fantasyPoints += fp.total;
      });
      fantasy.potm.forEach((winner) => {
        ensurePlayer(winner).potmCount += 1;
      });

      (match.innings || []).forEach((inn) => {
        (inn.batting || []).forEach((bat) => {
          const p = ensurePlayer(bat.player);
          const runs = bat.runs || 0;
          const balls = bat.balls || 0;

          p.hasBatted = true;
          p.battingInnings += 1;
          p.runs += runs;
          p.ballsFaced += balls;
          p.fours += bat.fours || 0;
          p.sixes += bat.sixes || 0;

          if (bat.out) {
            p.dismissals += 1;
          } else {
            p.notOuts += 1;
          }

          if (
            runs > p.highestScore ||
            (runs === p.highestScore && !bat.out && !p.highestScoreNotOut)
          ) {
            p.highestScore = runs;
            p.highestScoreNotOut = !bat.out;
          }

          // Cumulative milestone counts
          if (runs >= 20) p.scores20 += 1;
          if (runs >= 30) p.scores30 += 1;
          if (runs >= 40) p.scores40 += 1;
          if (runs >= 50) p.scores50 += 1;

          // Fielding credits
          if (bat.out && bat.dismissal && bat.dismissal.fielder) {
            const f = ensurePlayer(bat.dismissal.fielder);
            if (bat.dismissal.type === "caught") f.catches += 1;
            else if (bat.dismissal.type === "runout") f.runOuts += 1;
            else if (bat.dismissal.type === "stumped") f.stumpings += 1;
          }
        });

        (inn.bowling || []).forEach((bowl) => {
          const p = ensurePlayer(bowl.player);
          const balls = oversToBalls(bowl.overs);
          const runs = bowl.runs || 0;
          const wickets = bowl.wickets || 0;

          p.bowlingInnings += 1;
          p.ballsBowled += balls;
          p.runsConceded += runs;
          p.wickets += wickets;

          const spell = { wickets, runs };
          if (isBetterBowling(spell, p.bestBowling)) {
            p.bestBowling = spell;
          }
        });
      });
    });

    // Finalize derived metrics for each player
    const playerList = Object.values(players).map((p) => {
      const battingAvg =
        p.dismissals > 0 ? (p.runs / p.dismissals).toFixed(2) : "-";
      const strikeRate =
        p.ballsFaced > 0 ? ((p.runs / p.ballsFaced) * 100).toFixed(1) : "-";
      const highestScoreDisplay = p.hasBatted
        ? `${p.highestScore}${p.highestScoreNotOut ? "*" : ""}`
        : "-";

      const oversDisplay = p.ballsBowled > 0 ? ballsToOvers(p.ballsBowled) : "0";
      const economy =
        p.ballsBowled > 0
          ? (p.runsConceded / (p.ballsBowled / 6)).toFixed(2)
          : "-";
      const bowlingAvg =
        p.wickets > 0 ? (p.runsConceded / p.wickets).toFixed(2) : "-";
      const bowlingSR =
        p.wickets > 0 ? (p.ballsBowled / p.wickets).toFixed(1) : "-";
      const bestBowlingDisplay = p.bestBowling
        ? `${p.bestBowling.wickets}/${p.bestBowling.runs}`
        : "-";

      return {
        ...p,
        battingAvg,
        strikeRate,
        strikeRateNum: p.ballsFaced > 0 ? (p.runs / p.ballsFaced) * 100 : 0,
        highestScoreDisplay,
        oversDisplay,
        economy,
        economyNum:
          p.ballsBowled > 0 ? p.runsConceded / (p.ballsBowled / 6) : Infinity,
        bowlingAvg,
        bowlingSR,
        bestBowlingDisplay
      };
    });

    const playersByName = {};
    playerList.forEach((p) => {
      playersByName[p.name] = p;
    });

    // Group totals summed across every player
    const groupTotals = {
      totalRuns: playerList.reduce((sum, p) => sum + p.runs, 0),
      totalWickets: playerList.reduce((sum, p) => sum + p.wickets, 0),
      totalSixes: playerList.reduce((sum, p) => sum + p.sixes, 0),
      totalCatches: playerList.reduce((sum, p) => sum + p.catches, 0),
      totalMatches: matches.length,
      totalDays: dates.size
    };

    const battingLeaderboard = [...playerList]
      .filter((p) => p.battingInnings > 0)
      .sort((a, b) => b.runs - a.runs || b.strikeRateNum - a.strikeRateNum);

    const bowlingLeaderboard = [...playerList]
      .filter((p) => p.bowlingInnings > 0)
      .sort((a, b) => b.wickets - a.wickets || a.economyNum - b.economyNum);

    return {
      players: playersByName,
      playerList,
      groupTotals,
      battingLeaderboard,
      bowlingLeaderboard
    };
  }

  /**
   * Compute Yearly Wrap data for a specific year and player.
   */
  function computeYearlyWrap(allMatches, year, playerName) {
    const yearMatches = allMatches.filter(
      (m) => m.date && m.date.startsWith(String(year))
    );
    const stats = computeAllStats(yearMatches);
    const player = stats.players[playerName];
    if (!player) return null;

    // 3. Fun runs comparison (average team score = 55)
    const matchesWonAlone = (player.runs / 55).toFixed(1);
    const funComparison =
      player.runs > 0
        ? `Your ${player.runs} runs this year is enough to win ${matchesWonAlone} matches on your own.`
        : `Zero runs on the board this year — saving all your batting luck for next season.`;

    // 4. Single best day: date with highest (runs + wickets * 10)
    const byDate = {};
    yearMatches.forEach((m) => {
      if (!byDate[m.date]) byDate[m.date] = { runs: 0, wickets: 0 };
      (m.innings || []).forEach((inn) => {
        (inn.batting || []).forEach((b) => {
          if (b.player === playerName) byDate[m.date].runs += b.runs || 0;
        });
        (inn.bowling || []).forEach((bw) => {
          if (bw.player === playerName) byDate[m.date].wickets += bw.wickets || 0;
        });
      });
    });

    let bestDay = null;
    let bestScore = -1;
    Object.entries(byDate).forEach(([date, vals]) => {
      const score = vals.runs + vals.wickets * 10;
      if (score > bestScore) {
        bestScore = score;
        bestDay = { date, runs: vals.runs, wickets: vals.wickets };
      }
    });

    // 5. Most sixes or fours that year
    let boundaryInfo;
    if (player.sixes === 0 && player.fours === 0) {
      boundaryInfo = { type: "Boundaries", count: 0, label: "ANCHOR" };
    } else if (player.sixes > player.fours) {
      boundaryInfo = { type: "Sixes", count: player.sixes, label: "MAXIMUM" };
    } else if (player.fours > player.sixes) {
      boundaryInfo = { type: "Fours", count: player.fours, label: "CRAFTSMAN" };
    } else {
      boundaryInfo = { type: "Fours & Sixes (Tied)", count: player.sixes, label: "BALANCED" };
    }

    // 6. Cricket Personality (rule-based, guaranteed non-blank)
    const runsArr = stats.playerList.map((p) => p.runs).sort((a, b) => a - b);
    const wktsArr = stats.playerList.map((p) => p.wickets).sort((a, b) => a - b);
    const medianRuns = runsArr[Math.floor(runsArr.length / 2)] || 0;
    const medianWkts = wktsArr[Math.floor(wktsArr.length / 2)] || 0;
    const maxCatches = Math.max(...stats.playerList.map((p) => p.catches), 0);
    const maxMatches = Math.max(...stats.playerList.map((p) => p.matches), 0);

    let personality = { title: "The Gully Regular", reason: "Always shows up ready for a 4-over battle." };

    if (player.runs > medianRuns && player.wickets > medianWkts && player.runs > 0 && player.wickets > 0) {
      personality = {
        title: "The All-Rounder",
        reason: `Above-median impact with both bat (${player.runs} runs) and ball (${player.wickets} wickets).`
      };
    } else if (player.strikeRateNum >= 150 && (player.ballsBowled === 0 || player.economyNum > 12)) {
      personality = {
        title: "The Big Hitter",
        reason: `Scoring at a scorching ${player.strikeRate} strike rate whenever bat meets ball.`
      };
    } else if (player.ballsBowled > 0 && player.economyNum < 10 && player.wickets > 0) {
      personality = {
        title: "The Miser",
        reason: `Kept batters quiet at ${player.economy} economy while picking up ${player.wickets} wicket${player.wickets === 1 ? "" : "s"}.`
      };
    } else if (maxCatches > 0 && player.catches === maxCatches) {
      personality = {
        title: "Safe Hands",
        reason: `Led the group with ${player.catches} catch${player.catches === 1 ? "" : "es"} in the field.`
      };
    } else if (player.wickets >= 2 && player.wickets >= medianWkts) {
      personality = {
        title: "The Strike Bowler",
        reason: `Go-to wicket-taker with ${player.wickets} scalps this year.`
      };
    } else if (maxMatches > 0 && player.matches === maxMatches) {
      personality = {
        title: "Iron Man of the Year",
        reason: `Never missed the action — played ${player.matches} match${player.matches === 1 ? "" : "es"}.`
      };
    } else if (player.runs >= medianRuns && player.runs > 0) {
      personality = {
        title: "The Anchor",
        reason: `Steady presence at the crease with ${player.runs} runs.`
      };
    }

    // 7. Top Teammate & Top Opponent
    const teammates = {};
    const opponents = {};

    yearMatches.forEach((m) => {
      const teamA = (m.teamA && m.teamA.players) || [];
      const teamB = (m.teamB && m.teamB.players) || [];
      const inA = teamA.includes(playerName);
      const inB = teamB.includes(playerName);
      if (!inA && !inB) return;

      const myTeam = inA ? teamA : teamB;
      const oppTeam = inA ? teamB : teamA;

      myTeam.forEach((p) => {
        if (p !== playerName) teammates[p] = (teammates[p] || 0) + 1;
      });
      oppTeam.forEach((p) => {
        if (p !== playerName) opponents[p] = (opponents[p] || 0) + 1;
      });
    });

    function getTopPair(obj) {
      let max = 0;
      let names = [];
      Object.entries(obj).forEach(([name, count]) => {
        if (count > max) {
          max = count;
          names = [name];
        } else if (count === max && max > 0) {
          names.push(name);
        }
      });
      return { names, count: max };
    }

    const topTeammate = getTopPair(teammates);
    const topOpponent = getTopPair(opponents);

    // 8. Busiest calendar day in that year
    const matchesPerDay = {};
    yearMatches.forEach((m) => {
      matchesPerDay[m.date] = (matchesPerDay[m.date] || 0) + 1;
    });
    let busiestDay = { date: "-", count: 0 };
    Object.entries(matchesPerDay).forEach(([date, count]) => {
      if (count > busiestDay.count) {
        busiestDay = { date, count };
      }
    });

    return {
      year,
      player,
      groupTotals: stats.groupTotals,
      funComparison,
      bestDay,
      boundaryInfo,
      personality,
      topTeammate,
      topOpponent,
      busiestDay
    };
  }

  return {
    oversToBalls,
    ballsToOvers,
    calcBattingFantasy,
    calcBowlingFantasy,
    computeMatchFantasy,
    computeAllStats,
    computeYearlyWrap
  };
})();
