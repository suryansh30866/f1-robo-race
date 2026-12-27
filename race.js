(function () {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };
  const podium = $("podium");

  function setConnection(text, connected) {
    $("connection-label").textContent = text;
    $("connection-dot").classList.toggle("is-connected", Boolean(connected));
  }

  function createPodiumCard(team, position, className) {
    const card = document.createElement("article");
    card.className = "podium-card " + className;
    const rank = document.createElement("span");
    rank.className = "podium-rank";
    rank.textContent = "P" + position;
    const name = document.createElement("span");
    name.className = "podium-team";
    name.textContent = team ? team.name : "WAITING FOR GRID";
    const time = document.createElement("span");
    time.className = "podium-time";
    time.textContent = team ? RaceDomain.formatTime(team.raceTimeMs) : "—";
    card.append(rank, name, time);
    return card;
  }

  function createStandingsRow(team, position, leader) {
    const row = document.createElement("tr");
    if (position <= 3) row.className = "position-top-" + position;
    const positionCell = document.createElement("td");
    positionCell.className = "position-cell";
    positionCell.textContent = "P" + String(position).padStart(2, "0");
    const nameCell = document.createElement("td");
    nameCell.className = "team-cell";
    nameCell.textContent = team.name;
    const lapsCell = document.createElement("td");
    lapsCell.textContent = String(team.lapsCompleted || 0).padStart(2, "0");
    const timeCell = document.createElement("td");
    timeCell.className = "time-cell";
    timeCell.textContent = RaceDomain.formatTime(team.raceTimeMs);
    const gapCell = document.createElement("td");
    gapCell.className = "gap-cell";
    gapCell.textContent = RaceDomain.gapToLeader(team, leader);
    row.append(positionCell, nameCell, lapsCell, timeCell, gapCell);
    return row;
  }

  function render(state, error) {
    const sorted = RaceDomain.rankTeams(state.teams);
    const status = error ? "OFFLINE" : state.status;
    $("race-round").textContent = state.roundLabel || "RACE 01";
    $("race-title").setAttribute("aria-label", state.eventName || "Robo Race");
    $("race-status").textContent = status;
    $("race-status").className = "status-" + status.toLowerCase();
    $("updated-at").textContent = state.updatedAt ? new Date(state.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";
    setConnection(error ? "DATABASE ERROR" : (RaceStore.mode() === "LOCAL" ? "LOCAL PREVIEW" : "FIREBASE LIVE"), !error && RaceStore.mode() === "LIVE");
    $("team-count").textContent = sorted.length + (sorted.length === 1 ? " TEAM" : " TEAMS");

    podium.replaceChildren(
      createPodiumCard(sorted[1] || null, 2, "podium-second"),
      createPodiumCard(sorted[0] || null, 1, "podium-first"),
      createPodiumCard(sorted[2] || null, 3, "podium-third")
    );

    const body = $("standings-body");
    body.replaceChildren();
    if (!sorted.length) {
      const row = document.createElement("tr");
      row.className = "empty-row";
      const cell = document.createElement("td");
      cell.colSpan = 5;
      cell.textContent = error ? "Unable to read live race data. Check the Realtime Database rules." : "Starting grid will appear here when the race teams are saved.";
      row.append(cell);
      body.append(row);
      return;
    }
    sorted.forEach(function (team, index) { body.append(createStandingsRow(team, index + 1, sorted[0])); });
  }

  RaceStore.subscribe(render);
})();
