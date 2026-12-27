(function () {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };
  const loginPanel = $("login-panel");
  const controlPanel = $("control-panel");
  let race = RaceStore.defaults;
  let saveSequence = Promise.resolve();

  function showMessage(element, message, isError) {
    element.textContent = message || "";
    element.classList.toggle("is-error", Boolean(isError));
  }

  function setConnection(error) {
    const text = error ? "DATABASE ERROR" : (RaceStore.mode() === "LOCAL" ? "LOCAL PREVIEW" : (RaceStore.mode() === "LIVE" ? "FIREBASE LIVE" : "CONNECTING"));
    $("admin-connection").textContent = text;
    $("admin-connection-dot").classList.toggle("is-connected", !error && RaceStore.mode() === "LIVE");
  }

  function queueSave(nextRace, message) {
    saveSequence = saveSequence.then(function () {
      return RaceStore.save(nextRace).then(function (saved) {
        race = saved;
        setConnection(false);
        if (message) showMessage($("race-message"), message, false);
        return saved;
      });
    }).catch(function (error) {
      setConnection(error);
      showMessage($("race-message"), error && error.message ? error.message : "Could not save race data.", true);
      throw error;
    });
    return saveSequence;
  }

  function renderTimingRows() {
    const list = $("timing-list");
    const sorted = RaceDomain.rankTeams(race.teams);
    list.replaceChildren();
    $("timing-empty").hidden = sorted.length > 0;
    const enabled = sorted.length > 0;
    $("start-race").disabled = !enabled || race.status === "RACING";
    $("finish-race").disabled = !enabled || race.status !== "RACING";
    $("reset-timings").disabled = !enabled;
    $("session-light").classList.toggle("is-live", race.status === "RACING");
    $("admin-race-status").textContent = race.status;
    $("admin-race-status").className = "status-" + race.status.toLowerCase();

    sorted.forEach(function (team, index) {
      const row = document.createElement("article");
      row.className = "timing-row";
      const rank = document.createElement("span");
      rank.className = "timing-position";
      rank.textContent = "P" + String(index + 1).padStart(2, "0");
      const teamCopy = document.createElement("div");
      teamCopy.className = "timing-team-copy";
      const name = document.createElement("strong");
      name.className = "timing-team-name";
      name.textContent = team.name;
      const currentGap = document.createElement("span");
      currentGap.className = "timing-team-gap";
      currentGap.textContent = RaceDomain.gapToLeader(team, sorted[0]);
      teamCopy.append(name, currentGap);

      const lapsLabel = document.createElement("label");
      lapsLabel.className = "timing-field";
      lapsLabel.textContent = "LAPS";
      const lapsInput = document.createElement("input");
      lapsInput.type = "number";
      lapsInput.min = "0";
      lapsInput.max = "999";
      lapsInput.step = "1";
      lapsInput.inputMode = "numeric";
      lapsInput.value = String(team.lapsCompleted || 0);
      lapsInput.setAttribute("aria-label", team.name + " completed laps");
      lapsLabel.append(lapsInput);

      const timeLabel = document.createElement("label");
      timeLabel.className = "timing-field timing-time-field";
      timeLabel.textContent = "TOTAL TIME";
      const timeInput = document.createElement("input");
      timeInput.type = "text";
      timeInput.inputMode = "numeric";
      timeInput.maxLength = 10;
      timeInput.placeholder = "0:00:000";
      timeInput.value = team.raceTimeMs === null ? "0:00:000" : RaceDomain.formatTime(team.raceTimeMs);
      timeInput.dataset.unset = team.raceTimeMs === null ? "true" : "false";
      timeInput.addEventListener("input", function () { timeInput.dataset.unset = "false"; });
      timeInput.setAttribute("aria-label", team.name + " total race time in minutes, seconds and milliseconds");
      timeLabel.append(timeInput);

      const saveButton = document.createElement("button");
      saveButton.type = "button";
      saveButton.className = "button button-update";
      saveButton.textContent = "UPDATE";
      saveButton.addEventListener("click", function () {
        const laps = Number(lapsInput.value);
        const typedTime = timeInput.value.trim();
        const isUnset = timeInput.dataset.unset === "true";
        const milliseconds = isUnset ? null : RaceDomain.parseTime(typedTime);
        if (!Number.isInteger(laps) || laps < 0 || laps > 999) {
          showMessage($("race-message"), "Enter a whole lap count from 0 to 999.", true);
          lapsInput.focus();
          return;
        }
        if (!isUnset && milliseconds === null) {
          showMessage($("race-message"), "Use time format m:ss:mmm, for example 1:24:359.", true);
          timeInput.focus();
          return;
        }
        const nextTeams = race.teams.map(function (item) {
          return item.id === team.id ? Object.assign({}, item, { lapsCompleted: laps, raceTimeMs: milliseconds, updatedAt: Date.now() }) : item;
        });
        const nextRace = Object.assign({}, race, { teams: nextTeams });
        queueSave(nextRace, team.name + " timing updated. Live positions recalculated.").then(renderTimingRows).catch(function () {});
      });

      row.append(rank, teamCopy, lapsLabel, timeLabel, saveButton);
      list.append(row);
    });
  }

  function renderRace(nextRace, error) {
    race = nextRace || RaceStore.defaults;
    if (error) {
      setConnection(error);
      showMessage($("race-message"), "Realtime Database access failed. Check the Firebase project and database rules.", true);
    } else {
      setConnection(false);
    }
    const names = race.teams.map(function (team) { return team.name; }).join("\n");
    if (document.activeElement !== $("team-names")) $("team-names").value = names;
    updateGridCount();
    renderTimingRows();
  }

  function updateGridCount() {
    const names = $("team-names").value.split(/\r?\n/).map(function (name) { return name.trim(); }).filter(Boolean);
    $("grid-count").textContent = names.length + " / 14 TEAMS";
    $("grid-count").classList.toggle("is-error", names.length > 14);
  }

  $("team-names").addEventListener("input", updateGridCount);
  $("login-form").addEventListener("submit", function (event) {
    event.preventDefault();
    const button = $("login-button");
    button.disabled = true;
    showMessage($("login-message"), "Connecting to Firebase Authentication…", false);
    RaceStore.signIn($("admin-id").value, $("admin-password").value).catch(function (error) {
      showMessage($("login-message"), error && error.message ? error.message : "Could not sign in.", true);
    }).finally(function () {
      button.disabled = false;
    });
  });

  $("sign-out-button").addEventListener("click", function () { RaceStore.signOut(); });
  $("grid-form").addEventListener("submit", function (event) {
    event.preventDefault();
    const names = $("team-names").value.split(/\r?\n/).map(function (name) { return name.trim(); }).filter(Boolean);
    if (names.length < 10 || names.length > 14) {
      showMessage($("grid-message"), "Enter between 10 and 14 non-empty team names, one per line.", true);
      return;
    }
    const teams = names.map(function (name, index) {
      return { id: "team-" + (index + 1), name: name.slice(0, 42), lapsCompleted: 0, raceTimeMs: null, updatedAt: null };
    });
    const next = Object.assign({}, race, { teams: teams, status: "READY", startedAt: null });
    RaceStore.save(next).then(function (saved) {
      race = saved;
      showMessage($("grid-message"), "Starting grid saved. Team names are live on the index screen.", false);
      showMessage($("race-message"), "Grid ready. Start the race when bots are on the line.", false);
      renderTimingRows();
    }).catch(function (error) {
      showMessage($("grid-message"), error && error.message ? error.message : "Could not save the starting grid.", true);
    });
  });

  $("start-race").addEventListener("click", function () {
    if (!race.teams.length) return;
    queueSave(Object.assign({}, race, { status: "RACING", startedAt: Date.now() }), "Race started. Timing updates are live.").then(renderTimingRows).catch(function () {});
  });
  $("finish-race").addEventListener("click", function () {
    queueSave(Object.assign({}, race, { status: "FINISHED" }), "Race marked finished.").then(renderTimingRows).catch(function () {});
  });
  $("reset-timings").addEventListener("click", function () {
    const teams = race.teams.map(function (team) { return Object.assign({}, team, { lapsCompleted: 0, raceTimeMs: null, updatedAt: null }); });
    queueSave(Object.assign({}, race, { teams: teams, status: "READY", startedAt: null }), "All timings reset. Team grid saved.").then(renderTimingRows).catch(function () {});
  });

  RaceStore.onAuthStateChanged(function (user) {
    if (!user) {
      loginPanel.hidden = false;
      controlPanel.hidden = true;
      return;
    }
    const email = String(user.email || "").toLowerCase();
    if (email !== RaceStore.adminEmail) {
      RaceStore.signOut();
      showMessage($("login-message"), "This account is not the configured race-control admin.", true);
      return;
    }
    loginPanel.hidden = true;
    controlPanel.hidden = false;
    showMessage($("login-message"), "", false);
    RaceStore.subscribe(renderRace);
  });
})();
