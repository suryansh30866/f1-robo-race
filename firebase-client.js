(function () {
  "use strict";

  const LOCAL_KEY = "roboracce-live-f1-race-v1";
  const ADMIN_ID = String(window.ROBO_SCOREKEEPER_ID || "").trim().toLowerCase();
  const ADMIN_EMAIL = String(window.ROBO_SCOREKEEPER_AUTH_EMAIL || "").trim().toLowerCase();
  const config = window.ROBO_FIREBASE_CONFIG || {};
  const required = ["apiKey", "authDomain", "databaseURL", "projectId", "appId"];
  const configReady = required.every(function (key) { return Boolean(String(config[key] || "").trim()); });
  let database = null;
  let auth = null;
  let cloudError = "";
  let databaseReadable = false;

  const DEFAULT_RACE = {
    eventName: "ROBO RACE / GRAND PRIX",
    roundLabel: "RACE 01",
    status: "READY",
    startedAt: null,
    teams: [],
    updatedAt: null
  };

  if (configReady && window.firebase) {
    try {
      const app = window.firebase.apps.length ? window.firebase.app() : window.firebase.initializeApp(config);
      database = app.database();
      auth = app.auth();
    } catch (error) {
      cloudError = error && error.message ? error.message : "Firebase could not be initialized.";
    }
  } else if (!configReady) {
    cloudError = "Firebase configuration is incomplete.";
  } else {
    cloudError = "Firebase SDK did not load. Check your internet connection.";
  }

  function safeInteger(value, fallback, minimum, maximum) {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
  }

  function safeTime(value) {
    if (value === null || value === undefined || value === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
  }

  function cleanName(value, fallback) {
    return typeof value === "string" && value.trim() ? value.trim().slice(0, 42) : fallback;
  }

  function normalizeRace(raw) {
    const value = raw || {};
    const status = ["READY", "RACING", "FINISHED"].includes(value.status) ? value.status : "READY";
    const teams = Array.isArray(value.teams) ? value.teams.slice(0, 14).map(function (team, index) {
      const item = team || {};
      return {
        id: cleanName(item.id, "team-" + (index + 1)),
        name: cleanName(item.name, "TEAM " + (index + 1)),
        lapsCompleted: safeInteger(item.lapsCompleted, 0, 0, 999),
        raceTimeMs: safeTime(item.raceTimeMs),
        updatedAt: safeTime(item.updatedAt)
      };
    }) : [];

    return {
      eventName: cleanName(value.eventName, DEFAULT_RACE.eventName),
      roundLabel: cleanName(value.roundLabel, DEFAULT_RACE.roundLabel),
      status: status,
      startedAt: safeTime(value.startedAt),
      teams: teams,
      updatedAt: safeTime(value.updatedAt)
    };
  }

  function readLocal() {
    try {
      const stored = window.localStorage.getItem(LOCAL_KEY);
      return stored ? normalizeRace(JSON.parse(stored)) : normalizeRace(DEFAULT_RACE);
    } catch (error) {
      return normalizeRace(DEFAULT_RACE);
    }
  }

  function subscribe(callback) {
    if (database) {
      const ref = database.ref("live/f1/current");
      const listener = ref.on("value", function (snapshot) {
        databaseReadable = true;
        cloudError = "";
        callback(normalizeRace(snapshot.val()), null);
      }, function (error) {
        databaseReadable = false;
        cloudError = error && error.message ? error.message : "Could not read live race data.";
        callback(readLocal(), error);
      });
      return function () { ref.off("value", listener); };
    }

    callback(readLocal(), cloudError ? new Error(cloudError) : null);
    function onStorage(event) {
      if (event.key === LOCAL_KEY) callback(readLocal(), null);
    }
    function onLocalChange() { callback(readLocal(), null); }
    window.addEventListener("storage", onStorage);
    window.addEventListener("robo-f1-race-change", onLocalChange);
    return function () {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("robo-f1-race-change", onLocalChange);
    };
  }

  function saveRace(state) {
    const next = normalizeRace(Object.assign({}, state || {}, { updatedAt: Date.now() }));
    if (database) {
      return database.ref("live/f1/current").set(next).then(function () {
        return next;
      });
    }
    try {
      window.localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("robo-f1-race-change"));
      return Promise.resolve(next);
    } catch (error) {
      return Promise.reject(error);
    }
  }

  function signIn(id, password) {
    if (!auth) return Promise.reject(new Error(cloudError || "Firebase Authentication is not available."));
    if (!id || String(id).trim().toLowerCase() !== ADMIN_ID || !ADMIN_EMAIL) {
      return Promise.reject(new Error("Check the race-control admin ID."));
    }
    return auth.signInWithEmailAndPassword(ADMIN_EMAIL, password);
  }

  function signOut() {
    return auth ? auth.signOut() : Promise.resolve();
  }

  function onAuthStateChanged(callback) {
    if (!auth) {
      callback(null);
      return function () {};
    }
    return auth.onAuthStateChanged(callback);
  }

  function parseTime(value) {
    const input = String(value || "").trim();
    if (!input) return null;
    const match = input.match(/^(\d{1,3}):([0-5]\d)[.:](\d{1,3})$/);
    if (!match) return null;
    const fraction = match[3].padEnd(3, "0");
    return Number(match[1]) * 60000 + Number(match[2]) * 1000 + Number(fraction);
  }

  function formatTime(value) {
    const milliseconds = safeTime(value);
    if (milliseconds === null) return "—";
    const minutes = Math.floor(milliseconds / 60000);
    const seconds = Math.floor(milliseconds / 1000) % 60;
    const fraction = milliseconds % 1000;
    return minutes + ":" + String(seconds).padStart(2, "0") + ":" + String(fraction).padStart(3, "0");
  }

  function rankTeams(teams) {
    return (Array.isArray(teams) ? teams : []).map(function (team, index) {
      return { team: team, seed: index };
    }).sort(function (left, right) {
      const lapDifference = Number(right.team.lapsCompleted || 0) - Number(left.team.lapsCompleted || 0);
      if (lapDifference) return lapDifference;
      const leftTime = safeTime(left.team.raceTimeMs);
      const rightTime = safeTime(right.team.raceTimeMs);
      if (leftTime === null && rightTime !== null) return 1;
      if (leftTime !== null && rightTime === null) return -1;
      if (leftTime !== null && rightTime !== null && leftTime !== rightTime) return leftTime - rightTime;
      return left.seed - right.seed;
    }).map(function (entry) { return entry.team; });
  }

  function gapToLeader(team, leader) {
    if (!leader || team.id === leader.id) return team.id === (leader && leader.id) ? "LEADER" : "—";
    const lapGap = Math.max(0, Number(leader.lapsCompleted || 0) - Number(team.lapsCompleted || 0));
    if (lapGap) return "−" + lapGap + (lapGap === 1 ? " LAP" : " LAPS");
    const teamTime = safeTime(team.raceTimeMs);
    const leaderTime = safeTime(leader.raceTimeMs);
    if (teamTime !== null && leaderTime !== null) return "+" + formatTime(Math.max(0, teamTime - leaderTime));
    return "—";
  }

  window.RaceDomain = { parseTime: parseTime, formatTime: formatTime, rankTeams: rankTeams, gapToLeader: gapToLeader };
  window.RaceStore = {
    defaults: normalizeRace(DEFAULT_RACE),
    subscribe: subscribe,
    save: saveRace,
    signIn: signIn,
    signOut: signOut,
    onAuthStateChanged: onAuthStateChanged,
    isConfigured: function () { return Boolean(database && auth); },
    mode: function () { return !database ? "LOCAL" : (databaseReadable ? "LIVE" : (cloudError ? "OFFLINE" : "CONNECTING")); },
    setupMessage: function () { return cloudError; },
    adminEmail: ADMIN_EMAIL
  };
})();
