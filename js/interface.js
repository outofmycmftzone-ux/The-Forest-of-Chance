const state = {
  currentScreen: "home",
  initialized: false,
  actionHandler: null,
  lastFocusedElement: null
};

const SCREEN_PREFIX = "screen-";

function getElement(selector, root = document) {
  return root.querySelector(selector);
}

function getElements(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

function setText(selector, value, root = document) {
  const element = getElement(selector, root);

  if (element) {
    element.textContent = value ?? "";
  }

  return element;
}

function setHidden(selector, hidden, root = document) {
  const element = getElement(selector);

  if (element) {
    element.hidden = Boolean(hidden);
  }

  return element;
}

function setDisabled(selector, disabled, root = document) {
  const element = getElement(selector);

  if (element) {
    element.disabled = Boolean(disabled);
  }

  return element;
}

export function showScreen(screenName) {
  if (!screenName) {
    throw new Error("A screen name is required.");
  }

  const screens = getElements(".screen");
  const target = document.getElementById(
    `${SCREEN_PREFIX}${screenName}`
  );

  if (!target) {
    throw new Error(`Screen "${screenName}" does not exist.`);
  }

  screens.forEach(screen => {
    const active = screen === target;
    screen.classList.toggle("active", active);
    screen.setAttribute("aria-hidden", String(!active));
    screen.inert = !active;
  });

  state.currentScreen = screenName;
  target.focus?.({ preventScroll: true });

  return target;
}

export function getCurrentScreen() {
  return state.currentScreen;
}

export function setStatus(message, selector = "#app-status") {
  const element = getElement(selector);

  if (!element) return false;

  element.textContent = message ?? "";
  return true;
}

export function setGameStatus(message) {
  return setStatus(message, "[data-game-status]");
}

export function setSetupStatus(message) {
  return setText("[data-setup-status]", message);
}

export function setLoading(isLoading, message = "Loading...") {
  const app = getElement("#app");

  if (!app) return;

  app.setAttribute("aria-busy", String(Boolean(isLoading)));

  const status = getElement("#app-status");

  if (status && isLoading) {
    status.textContent = message;
  }

  getElements("[data-action]").forEach(control => {
    if (isLoading) {
      if (control.dataset.wasDisabled === undefined) {
        control.dataset.wasDisabled = String(control.disabled);
      }

      control.disabled = true;
    } else if (control.dataset.wasDisabled !== undefined) {
      control.disabled = control.dataset.wasDisabled === "true";
      delete control.dataset.wasDisabled;
    }
  });
}

export function setResumeAvailable(available) {
  const button = getElement("[data-resume-button]");

  if (!button) return false;

  button.hidden = !available;
  return true;
}

export function getPlayerNameInput() {
  return getElement("[data-player-name-input]")?.value.trim() ?? "";
}

export function clearPlayerNameInput() {
  const input = getElement("[data-player-name-input]");

  if (!input) return false;

  input.value = "";
  input.focus();

  return true;
}

export function setStartGameAvailable(available) {
  return setDisabled('[data-action="start-game"]', !available);
}

export function renderPlayerRoster(players) {
  if (!Array.isArray(players)) {
    throw new Error("Players must be provided as an array.");
  }

  const container = getElement("[data-player-roster]");

  if (!container) return false;

  container.replaceChildren();

  setText(
    "[data-player-count]",
    `${players.length} player${players.length === 1 ? "" : "s"}`
  );

  if (players.length === 0) {
    const empty = document.createElement("p");
    empty.dataset.playerEmptyState = "";
    empty.textContent = "No players have been added yet.";
    container.append(empty);
    setStartGameAvailable(false);
    return true;
  }

  players.forEach(player => {
    if (!player?.id || !player.name) return;

    const row = document.createElement("div");
    row.className = "player-roster-item";
    row.dataset.playerId = player.id;

    const name = document.createElement("span");
    name.className = "player-roster-name";
    name.textContent = player.name;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "text-button player-remove-button";
    remove.dataset.action = "remove-player";
    remove.dataset.playerId = player.id;
    remove.textContent = "Remove";
    remove.setAttribute(
      "aria-label",
      `Remove ${player.name}`
    );

    row.append(name, remove);
    container.append(row);
  });

  setStartGameAvailable(players.length > 0);

  return true;
}

export function renderPlayerReveal(player) {
  if (!player?.id || !player.name) {
    throw new Error("A valid player is required.");
  }

  setText("[data-player-name]", player.name);
  setText("[data-turn-player]", player.name);

  const photo = getElement("[data-player-photo]");

  if (photo) {
    if (player.photoUrl) {
      photo.src = player.photoUrl;
      photo.alt = `Photo of ${player.name}`;
      photo.hidden = false;
    } else {
      photo.removeAttribute("src");
      photo.alt = "";
      photo.hidden = true;
    }
  }

  const reveal = getElement("[data-player-reveal]");

  if (reveal) {
    reveal.dataset.playerId = player.id;
    reveal.hidden = false;
  }

  const placeholder = getElement(".player-placeholder");

  if (placeholder) {
    placeholder.hidden = Boolean(player.photoUrl);
  }
}

export function clearPlayerReveal() {
  const reveal = getElement("[data-player-reveal]");

  if (reveal) {
    reveal.hidden = true;
    delete reveal.dataset.playerId;
  }

  const photo = getElement("[data-player-photo]");

  if (photo) {
    photo.removeAttribute("src");
    photo.alt = "";
    photo.hidden = true;
  }

  setText("[data-player-name]", "");
  setText("[data-turn-player]", "");

  const placeholder = getElement(".player-placeholder");

  if (placeholder) {
    placeholder.hidden = false;
  }
}

export function renderTurnIndicator(turnNumber, playerName = "") {
  if (!Number.isInteger(turnNumber) || turnNumber < 1) {
    throw new Error("A valid turn number is required.");
  }

  setText("[data-turn-number]", `TURN ${turnNumber}`);

  if (playerName) {
    setText("[data-turn-player]", playerName);
  }
}

export function renderTurnPhase(phase) {
  const phases = {
    "player-selected": "player",
    "prompt-selected": "participants",
    "ready-to-present": "participants",
    "presented": "challenge"
  };

  const active = phases[phase];

  setHidden(
    "[data-challenge-type-selection]",
    active !== "player"
  );

  setHidden(
    "[data-participant-selection]",
    active !== "participants"
  );

  setHidden(
    "[data-challenge-display]",
    active !== "challenge"
  );

  return Boolean(active);
}

export function renderChallengeTypeSelection() {
  setHidden("[data-challenge-type-selection]", false);
  setHidden("[data-challenge-display]", true);
  setHidden("[data-participant-selection]", true);
}

export function renderParticipantSelection(candidates, options = {}) {
  if (!Array.isArray(candidates)) {
    throw new Error("Participant candidates must be an array.");
  }

  const container = getElement("[data-participant-list]");

  if (!container) return false;

  container.replaceChildren();

  const {
    minimum = 0,
    maximum = candidates.length,
    selectedIds = [],
    selection = "manual",
    partner = null
  } = options;

  const selected = new Set(selectedIds);

  if (partner) {
    const partnerLabel = document.createElement("p");
    partnerLabel.className = "participant-partner";
    partnerLabel.textContent =
      `${partner.name} will join as the assigned partner.`;
    container.append(partnerLabel);
  }

  if (selection === "random") {
    const randomMessage = document.createElement("p");
    randomMessage.className = "participant-instructions";
    randomMessage.textContent =
      minimum === maximum
        ? `The game will randomly select ${minimum} participant${minimum === 1 ? "" : "s"}.`
        : `The game will randomly select between ${minimum} and ${maximum} participants.`;
    container.append(randomMessage);
  } else {
    candidates.forEach(player => {
      const label = document.createElement("label");
      label.className = "participant-option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.name = "challenge-participant";
      checkbox.value = player.id;
      checkbox.checked = selected.has(player.id);

      const name = document.createElement("span");
      name.textContent = player.name;

      label.append(checkbox, name);
      container.append(label);
    });
  }

  const selectionSection = getElement(
    "[data-participant-selection]"
  );

  if (selectionSection) {
    selectionSection.hidden = false;
    selectionSection.dataset.minimum = String(minimum);
    selectionSection.dataset.maximum = String(maximum);
    selectionSection.dataset.selection = selection;
  }

  const confirmButton = getElement(
    '[data-action="confirm-participants"]'
  );

  if (confirmButton) {
    confirmButton.hidden = false;

    const selectedCount = getSelectedParticipantIds().length;

    confirmButton.disabled =
      selection !== "random" &&
      (selectedCount < minimum || selectedCount > maximum);
  }

  return true;
}

export function getSelectedParticipantIds() {
  return getElements(
    'input[name="challenge-participant"]:checked'
  ).map(input => input.value);
}

export function renderChallenge(prompt, player, participants = []) {
  if (!prompt?.text || !player?.name) {
    throw new Error("A valid prompt and player are required.");
  }

  setText("[data-challenge-text]", prompt.text);
  setText("[data-challenge-player]", player.name);

  const participantNames = participants
    .map(participant => participant.name)
    .filter(Boolean);

  setText(
    "[data-challenge-participants]",
    participantNames.join(", ")
  );

  setHidden("[data-challenge-type-selection]", true);
  setHidden("[data-participant-selection]", true);
  setHidden("[data-challenge-display]", false);

  return true;
}

export function clearChallengeDisplay() {
  setText("[data-challenge-text]", "");
  setText("[data-challenge-player]", "");
  setText("[data-challenge-participants]", "");

  setHidden("[data-challenge-display]", true);
}

export function setBottleSpinning(spinning) {
  const stage = getElement("[data-bottle-stage]");

  if (!stage) return false;

  stage.classList.toggle("is-spinning", Boolean(spinning));

  return true;
}

export function showPauseMenu() {
  const menu = getElement("[data-pause-menu]");

  if (!menu) return false;

  state.lastFocusedElement = document.activeElement;
  menu.hidden = false;

  const firstButton = getElement("button", menu);
  firstButton?.focus();

  return true;
}

export function hidePauseMenu() {
  const menu = getElement("[data-pause-menu]");

  if (!menu) return false;

  menu.hidden = true;

  if (state.lastFocusedElement?.isConnected) {
    state.lastFocusedElement.focus();
  }

  state.lastFocusedElement = null;

  return true;
}

export function showEndGameConfirmation() {
  const modal = getElement("[data-end-game-confirmation]");

  if (!modal) return false;

  state.lastFocusedElement = document.activeElement;
  modal.hidden = false;

  const cancelButton = getElement('[data-action="cancel-end-game"]', modal);
  cancelButton?.focus();

  return true;
}

export function hideEndGameConfirmation() {
  const modal = getElement("[data-end-game-confirmation]");

  if (!modal) return false;

  modal.hidden = true;

  if (state.lastFocusedElement?.isConnected) {
    state.lastFocusedElement.focus();
  }

  state.lastFocusedElement = null;

  return true;
}

export function setActionHandler(handler) {
  if (handler !== null && typeof handler !== "function") {
    throw new Error("Action handler must be a function.");
  }

  state.actionHandler = handler;
}

function handleDocumentClick(event) {
  const target = event.target instanceof Element
    ? event.target
    : event.target?.parentElement;

  const control = target?.closest("[data-action]");

  if (!control || control.disabled || control.hidden) return;

  const action = control.dataset.action;

  if (!action || !state.actionHandler) return;

  state.actionHandler(action, {
    control,
    value: control.dataset.value ?? null,
    playerId: control.dataset.playerId ?? null,
    screen: state.currentScreen
  });
}

function handleDocumentChange(event) {
  const control = event.target;

  if (
    control instanceof HTMLSelectElement &&
    control.matches("[data-player-setting]")
  ) {
    state.actionHandler?.("player-setting-change", {
      control,
      playerId: control.dataset.playerId ?? null,
      setting: control.dataset.setting ?? null,
      value: control.value,
      screen: state.currentScreen
    });

    return;
  }

  if (
    control instanceof HTMLInputElement &&
    control.matches("[data-player-setting]")
  ) {
    state.actionHandler?.("player-setting-change", {
      control,
      playerId: control.dataset.playerId ?? null,
      setting: control.dataset.setting ?? null,
      value: control.checked,
      screen: state.currentScreen
    });

    return;
  }

  if (
    !(control instanceof HTMLInputElement) ||
    control.name !== "challenge-participant"
  ) {
    return;
  }

  const selection = getElement("[data-participant-selection]");

  if (!selection) return;

  const minimum = Number(selection.dataset.minimum || 0);
  const maximum = Number(selection.dataset.maximum || 0);
  const selectedCount = getSelectedParticipantIds().length;

  getElements('input[name="challenge-participant"]').forEach(input => {
    input.disabled =
      !input.checked &&
      selectedCount >= maximum;
  });

  const confirmButton = getElement(
    '[data-action="confirm-participants"]'
  );

  if (confirmButton) {
    confirmButton.disabled =
      selection.dataset.selection !== "random" &&
      (selectedCount < minimum || selectedCount > maximum);
  }
}

export function initializeInterface(options = {}) {
  if (options.onAction) {
    setActionHandler(options.onAction);
  }

  if (state.initialized) return;

  document.addEventListener("click", handleDocumentClick);
  document.addEventListener("change", handleDocumentChange);

  state.initialized = true;
}

export function destroyInterface() {
  if (!state.initialized) return;

  document.removeEventListener("click", handleDocumentClick);
  document.removeEventListener("change", handleDocumentChange);

  state.initialized = false;
  state.actionHandler = null;
  state.lastFocusedElement = null;
}

export function getInterfaceState() {
  return {
    currentScreen: state.currentScreen,
    initialized: state.initialized
  };
}
