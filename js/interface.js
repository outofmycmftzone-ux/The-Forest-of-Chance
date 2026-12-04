
const state = {
  currentScreen: "home",
  initialized: false,
  actionHandler: null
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
  const element = getElement(selector, root);

  if (element) {
    element.hidden = Boolean(hidden);
  }

  return element;
}

export function showScreen(screenName) {
  if (!screenName) {
    throw new Error("A screen name is required.");
  }

  const screens = getElements(".screen");
  const targetId = `${SCREEN_PREFIX}${screenName}`;
  const target = document.getElementById(targetId);

  if (!target) {
    throw new Error(`Screen "${screenName}" does not exist.`);
  }

  screens.forEach(screen => {
    const active = screen === target;

    screen.classList.toggle("active", active);
    screen.setAttribute("aria-hidden", String(!active));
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

export function setLoading(isLoading, message = "Loading...") {
  const app = getElement("#app");

  if (!app) return;

  app.setAttribute("aria-busy", String(Boolean(isLoading)));

  const status = getElement("#app-status");

  if (status && isLoading) {
    status.textContent = message;
  }
}

export function renderPlayerReveal(player) {
  if (!player?.id || !player.name) {
    throw new Error("A valid player is required.");
  }

  setText("[data-player-name]", player.name);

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
}

export function renderTurnIndicator(
  turnNumber,
  playerName = ""
) {
  if (!Number.isInteger(turnNumber) || turnNumber < 1) {
    throw new Error("A valid turn number is required.");
  }

  setText("[data-turn-number]", `TURN ${turnNumber}`);

  if (playerName) {
    setText("[data-turn-player]", playerName);
  }
}

export function renderChallengeTypeSelection() {
  setHidden("[data-challenge-type-selection]", false);
  setHidden("[data-challenge-display]", true);
  setHidden("[data-participant-selection]", true);
}

export function renderParticipantSelection(
  candidates,
  options = {}
) {
  if (!Array.isArray(candidates)) {
    throw new Error("Participant candidates must be an array.");
  }

  const container = getElement("[data-participant-list]");

  if (!container) return false;

  container.replaceChildren();

  const {
    minimum = 0,
    maximum = candidates.length,
    selectedIds = []
  } = options;

  const selected = new Set(selectedIds);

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

  const selection = getElement("[data-participant-selection]");

  if (selection) {
    selection.hidden = false;
    selection.dataset.minimum = String(minimum);
    selection.dataset.maximum = String(maximum);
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
}

export function clearChallengeDisplay() {
  setText("[data-challenge-text]", "");
  setText("[data-challenge-player]", "");
  setText("[data-challenge-participants]", "");

  setHidden("[data-challenge-display]", true);
}

export function showPauseMenu() {
  const menu = getElement("[data-pause-menu]");

  if (!menu) return false;

  menu.hidden = false;
  menu.setAttribute("aria-modal", "true");

  const firstButton = getElement("button", menu);
  firstButton?.focus();

  return true;
}

export function hidePauseMenu() {
  const menu = getElement("[data-pause-menu]");

  if (!menu) return false;

  menu.hidden = true;
  menu.removeAttribute("aria-modal");

  return true;
}

export function setActionHandler(handler) {
  if (handler !== null && typeof handler !== "function") {
    throw new Error("Action handler must be a function.");
  }

  state.actionHandler = handler;
}

function handleDocumentClick(event) {
  const control = event.target.closest("[data-action]");

  if (!control || control.disabled) return;

  const action = control.dataset.action;

  if (!action || !state.actionHandler) return;

  state.actionHandler(action, {
    control,
    value: control.dataset.value ?? null,
    screen: state.currentScreen
  });
}

export function initializeInterface(options = {}) {
  if (state.initialized) {
    return;
  }

  if (options.onAction) {
    setActionHandler(options.onAction);
  }

  document.addEventListener("click", handleDocumentClick);

  state.initialized = true;
}

export function destroyInterface() {
  if (!state.initialized) return;

  document.removeEventListener("click", handleDocumentClick);

  state.initialized = false;
  state.actionHandler = null;
}

export function getInterfaceState() {
  return {
    currentScreen: state.currentScreen,
    initialized: state.initialized
  };
}
