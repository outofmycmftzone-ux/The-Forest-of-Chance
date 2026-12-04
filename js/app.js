
import {
  initializeInterface,
  destroyInterface,
  showScreen,
  showPauseMenu,
  hidePauseMenu,
  setStatus,
  setResumeAvailable,
  renderPlayerReveal,
  clearPlayerReveal,
  renderTurnIndicator,
  renderTurnPhase,
  renderChallengeTypeSelection,
  renderParticipantSelection,
  getSelectedParticipantIds,
  renderChallenge,
  clearChallengeDisplay,
  setBottleSpinning,
  setGameStatus
} from "./interface.js";

import {
  getPlayers,
  getPresentPlayers,
  createPlayer,
  removePlayer
} from "./players.js";

import {
  getActiveSession,
  startNewGame,
  finishActiveSession
} from "./session.js";

import {
  beginNextTurn,
  chooseChallengeType,
  getParticipantOptions,
  confirmParticipants,
  presentChallenge,
  finishCurrentTurn,
  getCurrentTurn
} from "./gameplay.js";

const APP_NAME = "The Forest of Chance";

const state = {
  initialized: false,
  currentScreen: "home",
  activeSessionExists: false,
  serviceWorkerRegistered: false,
  updateWaiting: false,
  updateActivating: false,
  actionBusy: false,
  endGameBusy: false,
  spinTimer: null,
  nextTurnTimer: null
};

let activeActionCount = 0;
let serviceWorkerRegistration = null;
let controllerChangeHandler = null;
let visibilityChangeHandler = null;

function updateStatus(message) {
  setStatus(message, "#app-status");
}

function updateSetupStatus(message) {
  const element = document.querySelector("[data-setup-status]");
  if (element) element.textContent = message || "";
}

function updateSetupSessionControls() {
  const resumeButton = document.querySelector(
    "[data-setup-resume-button]"
  );

  const endButton = document.querySelector(
    "[data-setup-end-game-button]"
  );

  if (resumeButton) {
    resumeButton.hidden = !state.activeSessionExists;
  }

  if (endButton) {
    endButton.hidden = !state.activeSessionExists;
  }
}

function navigate(screen) {
  showScreen(screen);
  state.currentScreen = screen;
}

function clearTimers() {
  if (state.spinTimer) {
    window.clearTimeout(state.spinTimer);
    state.spinTimer = null;
  }

  if (state.nextTurnTimer) {
    window.clearTimeout(state.nextTurnTimer);
    state.nextTurnTimer = null;
  }

  setBottleSpinning(false);
}

async function refreshPlayerRoster() {
  const players = await getPlayers();
  const roster = document.querySelector("[data-player-roster]");
  const count = document.querySelector("[data-player-count]");
  const startButton = document.querySelector(
    '[data-action="start-game"]'
  );

  if (count) {
    count.textContent =
      `${players.length} player${players.length === 1 ? "" : "s"}`;
  }

  if (roster) {
    roster.replaceChildren();

    if (players.length === 0) {
      const empty = document.createElement("p");
      empty.dataset.playerEmptyState = "";
      empty.textContent = "No players have been added yet.";
      roster.append(empty);
    } else {
      players.forEach(player => {
        const row = document.createElement("div");
        row.className = "setup-player-row";

        const name = document.createElement("span");
        name.textContent = player.name;

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "text-button";
        removeButton.dataset.action = "remove-player";
        removeButton.dataset.playerId = player.id;
        removeButton.textContent = "Remove";
        removeButton.disabled = state.activeSessionExists;

        row.append(name, removeButton);
        roster.append(row);
      });
    }
  }

  if (startButton) {
    startButton.disabled =
      players.filter(player => player.isPresent).length === 0 ||
      state.activeSessionExists;
  }

  updateSetupSessionControls();

  return players;
}

async function hasUnfinishedGame() {
  try {
    const session = await getActiveSession();
    state.activeSessionExists = Boolean(session);
    return state.activeSessionExists;
  } catch (error) {
    console.error("Unable to check active game:", error);
    return true;
  }
}

async function activateWaitingUpdate() {
  if (
    !serviceWorkerRegistration?.waiting ||
    state.updateActivating
  ) {
    return false;
  }

  if (await hasUnfinishedGame()) {
    state.updateWaiting = true;
    return false;
  }

  state.updateWaiting = false;
  state.updateActivating = true;

  serviceWorkerRegistration.waiting.postMessage({
    type: "SKIP_WAITING"
  });

  return true;
}

function watchForWorkerInstallation(registration) {
  registration.addEventListener("updatefound", () => {
    const installingWorker = registration.installing;

    if (!installingWorker) return;

    installingWorker.addEventListener("statechange", async () => {
      if (
        installingWorker.state === "installed" &&
        navigator.serviceWorker.controller
      ) {
        state.updateWaiting = true;
        await activateWaitingUpdate();
      }
    });
  });
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    updateStatus("Offline support is unavailable in this browser.");
    return false;
  }

  try {
    serviceWorkerRegistration =
      await navigator.serviceWorker.register(
        "./service-worker.js",
        { updateViaCache: "none" }
      );

    state.serviceWorkerRegistered = true;

    watchForWorkerInstallation(serviceWorkerRegistration);

    if (serviceWorkerRegistration.waiting) {
      state.updateWaiting = true;
      await activateWaitingUpdate();
    }

    try {
      await serviceWorkerRegistration.update();
    } catch (error) {
      console.warn("Background update check failed:", error);
    }

    return true;
  } catch (error) {
    console.error("Service worker registration failed:", error);
    updateStatus("The forest awaits. Offline setup is pending.");
    return false;
  }
}

async function checkSavedGame() {
  try {
    const session = await getActiveSession();

    state.activeSessionExists = Boolean(session);
    setResumeAvailable(state.activeSessionExists);
    updateSetupSessionControls();

    if (session) {
      updateStatus("An unfinished game is saved.");
      return session;
    }

    updateStatus("The forest awaits.");
    return null;
  } catch (error) {
    console.error("Saved game check failed:", error);
    updateStatus("Local game storage is unavailable.");
    return null;
  }
}

function showSelectedPlayer(player, turn, spin = false) {
  if (!player || !turn) {
    throw new Error("The selected player could not be loaded.");
  }

  clearPlayerReveal();
  clearChallengeDisplay();

  renderTurnIndicator(turn.turnNumber);
  renderTurnPhase("player-selected");
  setGameStatus("");

  if (!spin) {
    setBottleSpinning(false);
    renderPlayerReveal(player);
    renderChallengeTypeSelection();
    return;
  }

  setBottleSpinning(true);

  state.spinTimer = window.setTimeout(() => {
    state.spinTimer = null;

    if (state.endGameBusy) {
      setBottleSpinning(false);
      return;
    }

    setBottleSpinning(false);
    renderPlayerReveal(player);
    renderChallengeTypeSelection();
  }, 3000);
}

function showPresentedChallenge(result) {
  if (!result?.prompt || !result?.player) {
    throw new Error("The selected challenge could not be displayed.");
  }

  clearTimers();
  renderPlayerReveal(result.player);
  renderTurnIndicator(result.turn.turnNumber, result.player.name);
  renderChallenge(
    result.prompt,
    result.player,
    result.participants || []
  );
  setGameStatus("");
}

async function presentSelectedPrompt(prompt) {
  const options = await getParticipantOptions(prompt);

  const needsParticipants =
    options.partnerRequired ||
    options.minimum > 0 ||
    options.maximum > 0;

  if (!needsParticipants) {
    const result = await presentChallenge(prompt);
    showPresentedChallenge(result);
    return;
  }

  renderTurnPhase("prompt-selected");

  renderParticipantSelection(options.candidates, {
    minimum: options.minimum,
    maximum: options.maximum,
    selection: options.selection,
    partner: options.partner
  });

  setGameStatus("Confirm who will join this challenge.");
}

async function startNextTurn() {
  if (state.endGameBusy) {
    throw new Error("The game is being ended.");
  }

  const session = await getActiveSession();

  if (!session) {
    throw new Error("There is no active game.");
  }

  const result = await beginNextTurn();

  if (state.endGameBusy) return;

  state.activeSessionExists = true;
  setResumeAvailable(true);
  updateSetupSessionControls();

  showSelectedPlayer(result.player, result.turn, true);
}

async function restoreCurrentGame() {
  const session = await getActiveSession();

  if (!session) {
    state.activeSessionExists = false;
    setResumeAvailable(false);
    updateSetupSessionControls();
    navigate("home");
    updateStatus("There is no unfinished game to resume.");
    return false;
  }

  state.activeSessionExists = true;
  setResumeAvailable(true);
  updateSetupSessionControls();
  navigate("gameplay");

  const turn = session.currentTurn;

  if (!turn || turn.completed) {
    await startNextTurn();
    return true;
  }

  const current = await getCurrentTurn();

  if (!current?.player) {
    throw new Error("The current player could not be restored.");
  }

  clearTimers();
  renderPlayerReveal(current.player);
  renderTurnIndicator(turn.turnNumber, current.player.name);

  if (turn.phase === "player-selected") {
    clearChallengeDisplay();
    renderChallengeTypeSelection();
    renderTurnPhase("player-selected");
    return true;
  }

  if (!current.prompt) {
    throw new Error("The saved challenge could not be restored.");
  }

  if (turn.phase === "prompt-selected") {
    await presentSelectedPrompt(current.prompt);
    return true;
  }

  if (turn.phase === "ready-to-present") {
    const result = await presentChallenge(current.prompt);
    showPresentedChallenge(result);
    return true;
  }

  if (turn.phase === "presented") {
    showPresentedChallenge(current);
    return true;
  }

  throw new Error("The saved turn has an unknown state.");
}

async function startGame() {
  const existing = await getActiveSession();

  if (existing) {
    state.activeSessionExists = true;
    setResumeAvailable(true);
    await refreshPlayerRoster();

    updateSetupStatus(
      "An unfinished game exists. Resume it or end it before starting a new game."
    );
    return;
  }

  const players = await getPresentPlayers();

  if (players.length === 0) {
    updateSetupStatus("Add at least one player before starting.");
    return;
  }

  await startNewGame({});

  state.activeSessionExists = true;
  setResumeAvailable(true);
  updateSetupSessionControls();
  navigate("gameplay");

  await startNextTurn();
}

async function addPlayer() {
  const input = document.querySelector("[data-player-name-input]");
  const name = input?.value.trim();

  if (!name) {
    updateSetupStatus("Enter a player name first.");
    input?.focus();
    return;
  }

  await createPlayer(name);

  if (input) {
    input.value = "";
    input.focus();
  }

  await refreshPlayerRoster();
  updateSetupStatus(
    state.activeSessionExists
      ? "Player added. They can be selected in a future turn."
      : "Player added."
  );
}

async function deletePlayer(details) {
  if (state.activeSessionExists) {
    updateSetupStatus(
      "Players cannot be removed during an active game."
    );
    return;
  }

  const playerId =
    details.playerId ||
    details.control?.dataset.playerId;

  if (!playerId) return;

  const players = await getPlayers();
  const player = players.find(item => item.id === playerId);

  if (!player) return;

  if (!window.confirm(`Remove ${player.name} from the player list?`)) {
    return;
  }

  await removePlayer(playerId);
  await refreshPlayerRoster();
  updateSetupStatus(`${player.name} was removed.`);
}

async function chooseType(type) {
  const result = await chooseChallengeType(type);
  await presentSelectedPrompt(result.prompt);
}

async function confirmSelectedParticipants() {
  const selectedIds = getSelectedParticipantIds();

  await confirmParticipants(selectedIds);

  const current = await getCurrentTurn();

  if (!current?.prompt) {
    throw new Error("The selected challenge could not be loaded.");
  }

  const result = await presentChallenge(current.prompt);
  showPresentedChallenge(result);
}

async function finishTurn(result) {
  await finishCurrentTurn(result);

  setGameStatus(
    result === "pass"
      ? "Challenge passed."
      : "Challenge completed."
  );

  if (state.nextTurnTimer) {
    window.clearTimeout(state.nextTurnTimer);
  }

  state.nextTurnTimer = window.setTimeout(async () => {
    state.nextTurnTimer = null;

    if (
      state.currentScreen !== "gameplay" ||
      state.endGameBusy
    ) {
      return;
    }

    try {
      await startNextTurn();
    } catch (error) {
      console.error("Unable to start the next turn:", error);
      setGameStatus(
        error.message || "Unable to start the next turn."
      );
    }
  }, 1500);
}

async function endGame() {
  if (state.endGameBusy) return false;

  // Ask first, so the user gets an immediate response to the click.
  const confirmed = window.confirm(
    "End this game? Your current session will be saved as your latest replay."
  );

  if (!confirmed) return false;

  state.endGameBusy = true;
  setGameStatus("Saving your game and preparing the replay...");

  clearTimers();

  try {
    const existing = await getActiveSession();

    if (!existing) {
      state.activeSessionExists = false;
      setResumeAvailable(false);
      updateSetupSessionControls();

      navigate("setup");
      await refreshPlayerRoster();

      updateSetupStatus("There is no active game to end.");
      return false;
    }

    await finishActiveSession();

    // Do not tell the user the game ended until storage confirms it.
    const remainingSession = await getActiveSession();

    if (remainingSession) {
      throw new Error(
        "The game could not be ended. The active session is still saved."
      );
    }

    state.activeSessionExists = false;
    setResumeAvailable(false);
    updateSetupSessionControls();

    hidePauseMenu();
    navigate("setup");

    await refreshPlayerRoster();

    updateSetupStatus(
      "Game ended. Your replay has been saved. You can now start a new game."
    );

    return true;
  } finally {
    state.endGameBusy = false;
  }
}

async function dispatchAction(action, details) {
  switch (action) {
    case "new-game": {
      if (await hasUnfinishedGame()) {
        setResumeAvailable(true);
        navigate("setup");
        await refreshPlayerRoster();

        updateSetupStatus(
          "You have an unfinished game. Resume it or end it before starting a new one."
        );
        return;
      }

      navigate("setup");
      await refreshPlayerRoster();
      updateSetupStatus("");
      break;
    }

    case "players":
      hidePauseMenu();
      navigate("setup");
      await refreshPlayerRoster();
      updateSetupStatus("");
      break;

    case "settings":
      updateStatus("Settings are not available yet.");
      break;

    case "add-player":
      await addPlayer();
      break;

    case "remove-player":
      await deletePlayer(details);
      break;

    case "start-game":
      await startGame();
      break;

    case "back-home":
      navigate("home");
      await checkSavedGame();
      break;

    case "resume-game":
      hidePauseMenu();
      await restoreCurrentGame();
      break;

    case "pause":
      showPauseMenu();
      break;

    case "resume":
      hidePauseMenu();
      await restoreCurrentGame();
      break;

    case "home":
      hidePauseMenu();
      clearTimers();
      navigate("home");
      await checkSavedGame();
      break;

    case "end-game":
      await endGame();
      break;

    case "truth":
      await chooseType("truth");
      break;

    case "dare":
      await chooseType("dare");
      break;

    case "confirm-participants":
      await confirmSelectedParticipants();
      break;

    case "complete":
      await finishTurn("complete");
      break;

    case "pass":
      await finishTurn("pass");
      break;

    case "boundaries":
      setGameStatus(
        "Challenge boundaries will be added in a later setup update."
      );
      break;

    default:
      console.warn(`Unregistered interface action: ${action}`);
      updateStatus("That action is not connected yet.");
  }
}

function handleAction(action, details = {}) {
  // End Game is allowed to interrupt a pending action.
  if (activeActionCount > 0 && action !== "end-game") {
    return;
  }

  if (action === "end-game" && state.endGameBusy) {
    return;
  }

  activeActionCount += 1;
  state.actionBusy = true;

  void dispatchAction(action, details)
    .catch(error => {
      console.error("Interface action failed:", error);

      const message = error?.message || "Something went wrong.";

      if (state.currentScreen === "setup") {
        updateSetupStatus(message);
      } else {
        setGameStatus(message);
      }
    })
    .finally(() => {
      activeActionCount = Math.max(0, activeActionCount - 1);
      state.actionBusy = activeActionCount > 0;
    });
}

export async function checkForSafeUpdate() {
  const active = await hasUnfinishedGame();

  if (active) {
    state.updateWaiting = Boolean(
      serviceWorkerRegistration?.waiting
    );

    return false;
  }

  return activateWaitingUpdate();
}

function installLifecycleListeners() {
  controllerChangeHandler = () => {
    if (!state.updateActivating) return;
    window.location.reload();
  };

  visibilityChangeHandler = async () => {
    if (document.visibilityState !== "visible") return;

    if (serviceWorkerRegistration) {
      try {
        await serviceWorkerRegistration.update();
      } catch (error) {
        console.warn("Update check failed:", error);
      }
    }

    await checkForSafeUpdate();
  };

  navigator.serviceWorker?.addEventListener(
    "controllerchange",
    controllerChangeHandler
  );

  document.addEventListener(
    "visibilitychange",
    visibilityChangeHandler
  );
}

function removeLifecycleListeners() {
  if (controllerChangeHandler) {
    navigator.serviceWorker?.removeEventListener(
      "controllerchange",
      controllerChangeHandler
    );
  }

  if (visibilityChangeHandler) {
    document.removeEventListener(
      "visibilitychange",
      visibilityChangeHandler
    );
  }

  controllerChangeHandler = null;
  visibilityChangeHandler = null;
}

export async function initializeApp() {
  if (state.initialized) return;

  document.title = APP_NAME;

  initializeInterface({
    onAction: handleAction
  });

  navigate("home");
  state.initialized = true;

  installLifecycleListeners();

  await checkSavedGame();
  await registerServiceWorker();
}

export function getAppState() {
  return {
    ...state
  };
}

export function shutdownApp() {
  clearTimers();
  removeLifecycleListeners();
  destroyInterface();

  state.initialized = false;
}

initializeApp();
