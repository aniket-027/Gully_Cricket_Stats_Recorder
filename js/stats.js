/**
 * Pure computation engine for Gully Cricket Stats.
 */
const CricketStats = (() => {
  function oversToBalls(overs) {
    if (overs === null || overs === undefined || isNaN(overs)) return 0;
    const str = String(overs);
    const parts = str.split(".");
    const whole = parseInt(parts[0], 10) || 0;
    const rem = parts[1] ? parseInt(parts[1][0], 10) || 0 : 0;
    return whole * 6 + rem;
  }

  function ballsToOvers(balls) {
    const whole = Math.floor(balls / 6);
    const rem = balls % 6;
    return rem === 0 ? `${whole}` : `${whole}.${rem}`;
  }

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

  function getMatchWinner(match) {
    const res = String(match.result || "").toLowerCase();
    if (res.includes("tie") || res.includes("tied") || res.includes("draw") || res.includes("no result")) {
      return null;
    }
    const nameA = match.teamA && match.teamA.name ? match.teamA.name : "";
    const nameB = match.teamB && match.teamB.name ? match.teamB.name : "";
    if (nameA && res.includes(nameA.toLowerCase()) && res.includes("won")) return nameA;
    if (nameB && res.includes(nameB.toLowerCase()) && res.includes("won")) return nameB;

    if (match.innings && match.innings.length >= 2) {
      const r1 = match.innings[0].runs || 0;
      const r2 = match.innings[1].runs || 0;
      if (r1 > r2) return match.innings[0].team;
      if (r2 > r1) return match.innings[1].team;
    }
    return null;
  }

  function computeDaySeries(dayMatches) {
    const matchups = {};
    dayMatches.forEach((m) => {
      const a = (m.teamA && m.teamA.name) || "Team A";
      const b = (m.teamB && m.teamB.name) || "Team B";
      const pair = [a, b].sort((x, y) => x.localeCompare(y));
      const key = `${pair[0]}|||${pair[1]}`;

      if (!matchups[key]) {
        matchups[key] = { team1: pair[0], team2: pair[1], wins1: 0, wins2: 0, ties: 0 };
      }
      const winner = getMatchWinner(m);
      if (winner === pair[0]) matchups[key].wins1 += 1;
      else if (winner === pair[1]) matchups[key].wins2 += 1;
      else matchups[key].ties += 1;
    });

    return Object.values(matchups).map((s) => {
      if (s.wins2 > s.wins1) {
        return { team1: s.team2, team2: s.team1, wins1: s.wins2, wins2: s.wins1, ties: s.ties };
      }
      return s;
    });
  }

  function calcBattingFantasy(bat) {
    const runs = bat.runs || 0;
    const balls = bat.balls || 0;
    const fours = bat.fours || 0;
    const sixes = bat.sixes || 0;
    
    let pts = runs + fours * 1 + sixes * 2;
    if (runs >= 50) pts += 20;
      else if (runs >= 40) pts += 15;
      else if (runs >= 30) pts += 10;
      else if (runs >= 20) pts += 5;

    if (bat.out && runs === 0 && balls >= 1) pts -= 3;

    if (balls >= 5) {
      const sr = (runs / balls) * 100;
      if (sr >= 200) pts += 6;
      else if (sr >= 150) pts += 4;
      else if (sr >= 100) pts += 2;
      else if (sr < 50) pts -= 2;
    }
    return pts;
  }

  function calcBowlingFantasy(bowl) {
    const wickets = bowl.wickets || 0;
    const runs = bowl.runs || 0;
    const balls = oversToBalls(bowl.overs);

    let pts = wickets * 20;
    if (wickets >= 4) pts += 35;
    else if (wickets === 3) pts += 20;
    else if (wickets === 2) pts += 10;

    if (balls >= 6 && runs <= 4) pts += 8;

    if (balls > 0) {
      const econ = runs / (balls / 6);
      if (econ < 6) pts += 20;
      else if (econ < 10) pts += 15;
      else if (econ < 12) pts += 10;
      else if (econ < 18) pts += 5;
      else if (econ < 20) pts -= 5;
      else pts -= 10;
    }
    return pts;
  }

  function computeMatchFantasy(match) {
    const players = getMatchPlayers(match);
    const map = {};

    players.forEach((name) => {
      map[name] = { player: name, participation: 4, batting: 0, bowling: 0, fielding: 0, total: 4 };
    });

    (match.innings || []).forEach((inn) => {
      (inn.batting || []).forEach((bat) => {
        if (!map[bat.player]) {
          map[bat.player] = { player: bat.player, participation: 4, batting: 0, bowling: 0, fielding: 0, total: 4 };
        }
        map[bat.player].batting += calcBattingFantasy(bat);

        if (bat.out && bat.dismissal && bat.dismissal.fielder) {
          const fielder = bat.dismissal.fielder;
          const type = bat.dismissal.type;
          if (!map[fielder]) {
            map[fielder] = { player: fielder, participation: 4, batting: 0, bowling: 0, fielding: 0, total: 4 };
          }
          if (type === "caught") map[fielder].fielding += 10;
          else if (type === "runout") map[fielder].fielding += 10;
          else if (type === "stumped") map[fielder].fielding += 10;
        }
      });

      (inn.bowling || []).forEach((bowl) => {
        if (!map[bowl.player]) {
          map[bowl.player] = { player: bowl.player, participation: 4, batting: 0, bowling: 0, fielding: 0, total: 4 };
        }
        map[bowl.player].bowling += calcBowlingFantasy(bowl);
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

  function isBetterBowling(a, b) {
    if (!b) return true;
    if (a.wickets !== b.wickets) return a.wickets > b.wickets;
    return a.runs < b.runs;
  }

  function computeAllStats(matches) {
    const players = {};
    const dates = new Set();

    function ensurePlayer(name) {
      if (!players[name]) {
        players[name] = {
          name,
          matches: 0,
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
          bowlingInnings: 0,
          ballsBowled: 0,
          runsConceded: 0,
          wickets: 0,
          bestBowling: null,
          catches: 0,
          runOuts: 0,
          stumpings: 0,
          fantasyPoints: 0,
          bestMatchFP: -Infinity,
          potmCount: 0
        };
      }
      return players[name];
    }

    matches.forEach((match) => {
      if (match.date) dates.add(match.date);

      getMatchPlayers(match).forEach((name) => {
        ensurePlayer(name).matches += 1;
      });

      const fantasy = computeMatchFantasy(match);
      Object.values(fantasy.byPlayer).forEach((fp) => {
        const p = ensurePlayer(fp.player);
        p.fantasyPoints += fp.total;
        if (fp.total > p.bestMatchFP) p.bestMatchFP = fp.total;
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

          if (bat.out) p.dismissals += 1;
          else p.notOuts += 1;

          if (
            runs > p.highestScore ||
            (runs === p.highestScore && !bat.out && !p.highestScoreNotOut)
          ) {
            p.highestScore = runs;
            p.highestScoreNotOut = !bat.out;
          }

          if (runs >= 20) p.scores20 += 1;
          if (runs >= 30) p.scores30 += 1;
          if (runs >= 40) p.scores40 += 1;
          if (runs >= 50) p.scores50 += 1;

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

    const playerList = Object.values(players).map((p) => {
      const battingAvgNum = p.dismissals > 0 ? p.runs / p.dismissals : -1;
      const battingAvg = p.dismissals > 0 ? battingAvgNum.toFixed(2) : "-";
      const strikeRateNum = p.ballsFaced > 0 ? (p.runs / p.ballsFaced) * 100 : -1;
      const strikeRate = p.ballsFaced > 0 ? strikeRateNum.toFixed(1) : "-";
      const highestScoreDisplay = p.hasBatted
        ? `${p.highestScore}${p.highestScoreNotOut ? "*" : ""}`
        : "-";

      const oversDisplay = p.ballsBowled > 0 ? ballsToOvers(p.ballsBowled) : "0";
      const economyNum = p.ballsBowled > 0 ? p.runsConceded / (p.ballsBowled / 6) : Infinity;
      const economy = p.ballsBowled > 0 ? economyNum.toFixed(2) : "-";
      const bowlingAvg = p.wickets > 0 ? (p.runsConceded / p.wickets).toFixed(2) : "-";
      const bowlingSR = p.wickets > 0 ? (p.ballsBowled / p.wickets).toFixed(1) : "-";
      const bestBowlingDisplay = p.bestBowling
        ? `${p.bestBowling.wickets}/${p.bestBowling.runs}`
        : "-";
      const bestBowlingScore = p.bestBowling
        ? p.bestBowling.wickets * 1000 - p.bestBowling.runs
        : -1;

      const avgFPNum = p.matches > 0 ? p.fantasyPoints / p.matches : 0;

      return {
        ...p,
        battingAvg,
        battingAvgNum,
        strikeRate,
        strikeRateNum,
        highestScoreDisplay,
        oversDisplay,
        economy,
        economyNum,
        bowlingAvg,
        bowlingSR,
        bestBowlingDisplay,
        bestBowlingScore,
        avgFPNum,
        avgFP: avgFPNum.toFixed(1),
        bestMatchFP: p.bestMatchFP === -Infinity ? 0 : p.bestMatchFP
      };
    });

    const playersByName = {};
    playerList.forEach((p) => {
      playersByName[p.name] = p;
    });

    const groupTotals = {
      totalRuns: playerList.reduce((sum, p) => sum + p.runs, 0),
      totalWickets: playerList.reduce((sum, p) => sum + p.wickets, 0),
      totalFours: playerList.reduce((sum, p) => sum + p.fours, 0),
      totalSixes: playerList.reduce((sum, p) => sum + p.sixes, 0),
      totalCatches: playerList.reduce((sum, p) => sum + p.catches, 0),
      totalMatches: matches.length,
      totalDays: dates.size,
      totalPlayers: playerList.length
    };

    const battingLeaderboard = playerList.filter((p) => p.battingInnings > 0);
    const bowlingLeaderboard = playerList.filter((p) => p.bowlingInnings > 0);
    const fantasyLeaderboard = [...playerList].sort(
      (a, b) => b.fantasyPoints - a.fantasyPoints || b.avgFPNum - a.avgFPNum
    );

    return {
      players: playersByName,
      playerList,
      groupTotals,
      battingLeaderboard,
      bowlingLeaderboard,
      fantasyLeaderboard
    };
  }

  function computeGroupYearlyWrap(allMatches, year) {
    const yearMatches = allMatches.filter(
      (m) => m.date && m.date.startsWith(String(year))
    );
    const stats = computeAllStats(yearMatches);

    function topBy(list, getter) {
      let max = -Infinity;
      let winners = [];
      list.forEach((p) => {
        const val = getter(p);
        if (val > max) {
          max = val;
          winners = [p];
        } else if (val === max) {
          winners.push(p);
        }
      });
      return { winners, value: max === -Infinity ? 0 : max };
    }

    const mvp = topBy(stats.playerList, (p) => p.fantasyPoints);
    const topRuns = topBy(stats.playerList, (p) => p.runs);
    const topWickets = topBy(stats.playerList, (p) => p.wickets);
    const topSixes = topBy(stats.playerList, (p) => p.sixes);
    const topCatches = topBy(stats.playerList, (p) => p.catches);
    const ironMan = topBy(stats.playerList, (p) => p.matches);
    const topPotm = topBy(stats.playerList, (p) => p.potmCount);

    let bestKnock = null;
    let bestSpell = null;
    let highestTeam = null;
    let lowestTeam = null;
    const rivalryCounts = {};
    const duoCounts = {};
    const matchesPerDay = {};

    yearMatches.forEach((m) => {
      matchesPerDay[m.date] = (matchesPerDay[m.date] || 0) + 1;
      const winner = getMatchWinner(m);

      [
        { name: m.teamA && m.teamA.name, players: (m.teamA && m.teamA.players) || [] },
        { name: m.teamB && m.teamB.name, players: (m.teamB && m.teamB.players) || [] }
      ].forEach((team) => {
        const won = winner && team.name === winner;
        const ps = team.players;
        for (let i = 0; i < ps.length; i++) {
          for (let j = i + 1; j < ps.length; j++) {
            const pair = [ps[i], ps[j]].sort((a, b) => a.localeCompare(b));
            const key = `${pair[0]}|||${pair[1]}`;
            if (!duoCounts[key]) {
              duoCounts[key] = { p1: pair[0], p2: pair[1], matches: 0, wins: 0 };
            }
            duoCounts[key].matches += 1;
            if (won) duoCounts[key].wins += 1;
          }
        }
      });

      (m.innings || []).forEach((inn) => {
        const teamScore = {
          team: inn.team,
          runs: inn.runs || 0,
          wickets: inn.wickets || 0,
          overs: inn.overs || 0,
          date: m.date
        };
        if (!highestTeam || teamScore.runs > highestTeam.runs) highestTeam = teamScore;
        if (!lowestTeam || teamScore.runs < lowestTeam.runs) lowestTeam = teamScore;

        (inn.batting || []).forEach((b) => {
          const knock = {
            player: b.player,
            runs: b.runs || 0,
            balls: b.balls || 0,
            out: b.out,
            date: m.date
          };
          if (
            !bestKnock ||
            knock.runs > bestKnock.runs ||
            (knock.runs === bestKnock.runs && knock.balls < bestKnock.balls)
          ) {
            bestKnock = knock;
          }

          if (b.out && b.dismissal && b.dismissal.bowler) {
            const key = `${b.dismissal.bowler}|||${b.player}`;
            rivalryCounts[key] = (rivalryCounts[key] || 0) + 1;
          }
        });

        (inn.bowling || []).forEach((bw) => {
          const spell = {
            player: bw.player,
            wickets: bw.wickets || 0,
            runs: bw.runs || 0,
            date: m.date
          };
          if (isBetterBowling(spell, bestSpell)) {
            bestSpell = spell;
          }
        });
      });
    });

    let biggestRivalry = null;
    Object.entries(rivalryCounts).forEach(([key, count]) => {
      if (!biggestRivalry || count > biggestRivalry.count) {
        const [bowler, batter] = key.split("|||");
        biggestRivalry = { bowler, batter, count };
      }
    });

    const duos = Object.values(duoCounts).map((d) => ({
      ...d,
      winPct: Math.round((d.wins / d.matches) * 100)
    }));
    duos.sort((a, b) => b.wins - a.wins || b.winPct - a.winPct || b.matches - a.matches);
    const dreamDuo = duos[0] || null;

    let busiestDay = { date: "-", count: 0 };
    Object.entries(matchesPerDay).forEach(([date, count]) => {
      if (count > busiestDay.count) busiestDay = { date, count };
    });

    return {
      year,
      groupTotals: stats.groupTotals,
      mvp,
      topRuns,
      topWickets,
      topSixes,
      topCatches,
      ironMan,
      topPotm,
      bestKnock,
      bestSpell,
      highestTeam,
      lowestTeam,
      biggestRivalry,
      dreamDuo,
      busiestDay
    };
  }

  /**
   * Compute Individual Player Yearly Wrap (with Batting & Bowling Matchup Rivalries).
   */
  function computeYearlyWrap(allMatches, year, playerName) {
    const yearMatches = allMatches.filter(
      (m) => m.date && m.date.startsWith(String(year))
    );
    const stats = computeAllStats(yearMatches);
    const player = stats.players[playerName];
    if (!player) return null;

    const matchesWonAlone = (player.runs / 55).toFixed(1);
    const funComparison =
      player.runs > 0
        ? `Your ${player.runs} runs this year is enough to win ${matchesWonAlone} matches on your own.`
        : `Zero runs on the board this year — saving all your batting luck for next season.`;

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

    const teammates = {};
    const opponents = {};
    const synergyMap = {};
    const dismissedBy = {};
    const dismissedVictims = {};
    const batVsBowler = {}; // bowler -> { name, innings, runs }
    const bowlVsBatter = {}; // batter -> { name, innings, runs, balls }

    yearMatches.forEach((m) => {
      const teamA = (m.teamA && m.teamA.players) || [];
      const teamB = (m.teamB && m.teamB.players) || [];
      const inA = teamA.includes(playerName);
      const inB = teamB.includes(playerName);

      if (inA || inB) {
        const myTeamName = inA ? m.teamA.name : m.teamB.name;
        const myTeam = inA ? teamA : teamB;
        const oppTeam = inA ? teamB : teamA;
        const winner = getMatchWinner(m);
        const won = winner === myTeamName;
        const fp = computeMatchFantasy(m).byPlayer[playerName];
        const myFP = fp ? fp.total : 0;

        myTeam.forEach((p) => {
          if (p !== playerName) {
            teammates[p] = (teammates[p] || 0) + 1;
            if (!synergyMap[p]) synergyMap[p] = { name: p, matches: 0, wins: 0, totalFP: 0 };
            synergyMap[p].matches += 1;
            if (won) synergyMap[p].wins += 1;
            synergyMap[p].totalFP += myFP;
          }
        });
        oppTeam.forEach((p) => {
          if (p !== playerName) opponents[p] = (opponents[p] || 0) + 1;
        });
      }

      (m.innings || []).forEach((inn) => {
        const batters = inn.batting || [];
        const bowlers = inn.bowling || [];

        // Dismissal rivalries
        batters.forEach((b) => {
          if (b.out && b.dismissal && b.dismissal.bowler) {
            if (b.player === playerName) {
              const bowler = b.dismissal.bowler;
              dismissedBy[bowler] = (dismissedBy[bowler] || 0) + 1;
            }
            if (b.dismissal.bowler === playerName) {
              const batter = b.player;
              dismissedVictims[batter] = (dismissedVictims[batter] || 0) + 1;
            }
          }
        });

        // Batting matchup: playerName's runs in innings where each opposing bowler bowled
        const myBat = batters.find((b) => b.player === playerName);
        if (myBat && (myBat.balls > 0 || myBat.runs > 0 || myBat.out)) {
          bowlers.forEach((bw) => {
            if (bw.player && bw.player !== playerName) {
              if (!batVsBowler[bw.player]) {
                batVsBowler[bw.player] = { name: bw.player, innings: 0, runs: 0 };
              }
              batVsBowler[bw.player].innings += 1;
              batVsBowler[bw.player].runs += myBat.runs || 0;
            }
          });
        }

        // Bowling matchup: playerName's economy in innings where each opposing batter batted
        const myBowl = bowlers.find((bw) => bw.player === playerName);
        if (myBowl && oversToBalls(myBowl.overs) > 0) {
          const myBalls = oversToBalls(myBowl.overs);
          const myRuns = myBowl.runs || 0;
          batters.forEach((b) => {
            if (b.player && b.player !== playerName && (b.balls > 0 || b.runs > 0 || b.out)) {
              if (!bowlVsBatter[b.player]) {
                bowlVsBatter[b.player] = { name: b.player, innings: 0, runs: 0, balls: 0 };
              }
              bowlVsBatter[b.player].innings += 1;
              bowlVsBatter[b.player].runs += myRuns;
              bowlVsBatter[b.player].balls += myBalls;
            }
          });
        }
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
    const nemesis = getTopPair(dismissedBy);
    const favoriteVictim = getTopPair(dismissedVictims);

    // Batting matchup winners (most runs & least runs avg)
    const batMatchups = Object.values(batVsBowler).map((x) => ({
      ...x,
      avg: x.runs / x.innings,
      avgDisplay: (x.runs / x.innings).toFixed(1)
    }));
    const mostRunsAgainst = [...batMatchups].sort((a, b) => b.runs - a.runs || b.avg - a.avg)[0] || null;
    const leastRunsAgainst = [...batMatchups].sort((a, b) => a.avg - b.avg || a.runs - b.runs)[0] || null;

    // Bowling matchup winners (most expensive & most economical)
    const bowlMatchups = Object.values(bowlVsBatter).map((x) => {
      const econ = x.runs / (x.balls / 6);
      return { ...x, econ, econDisplay: econ.toFixed(2) };
    });
    const mostExpensiveAgainst = [...bowlMatchups].sort((a, b) => b.econ - a.econ || b.runs - a.runs)[0] || null;
    const mostEconomicalAgainst = [...bowlMatchups].sort((a, b) => a.econ - b.econ || a.runs - b.runs)[0] || null;

    const synergyList = Object.values(synergyMap).map((s) => ({
      ...s,
      winPct: Math.round((s.wins / s.matches) * 100),
      avgFP: (s.totalFP / s.matches).toFixed(1)
    }));
    synergyList.sort(
      (a, b) =>
        b.winPct - a.winPct ||
        b.wins - a.wins ||
        parseFloat(b.avgFP) - parseFloat(a.avgFP)
    );
    const bestSynergy = synergyList[0] || null;

    const matchesPerDay = {};
    yearMatches.forEach((m) => {
      matchesPerDay[m.date] = (matchesPerDay[m.date] || 0) + 1;
    });
    let busiestDay = { date: "-", count: 0 };
    Object.entries(matchesPerDay).forEach(([date, count]) => {
      if (count > busiestDay.count) busiestDay = { date, count };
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
      nemesis,
      favoriteVictim,
      mostRunsAgainst,
      leastRunsAgainst,
      mostExpensiveAgainst,
      mostEconomicalAgainst,
      bestSynergy,
      busiestDay
    };
  }

  return {
    oversToBalls,
    ballsToOvers,
    getMatchWinner,
    computeDaySeries,
    calcBattingFantasy,
    calcBowlingFantasy,
    computeMatchFantasy,
    computeAllStats,
    computeGroupYearlyWrap,
    computeYearlyWrap
  };
})();
