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
  setGameStatus,
  showEndGameConfirmation,
  hideEndGameConfirmation
} from "./interface.js";

import {
  getPlayers,
  getPresentPlayers,
  createPlayer,
  removePlayer,
  setPlayerPartner,
  setPlayerConsent,
  getPlayerPhoto,
  setPlayerPhoto,
  removePlayerPhoto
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
let rosterPhotoUrls = [];
let turnPhotoUrl = null;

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

function installBottleSpinAnimation() {
  if (document.getElementById("forest-bottle-spin-style")) return;

  const style = document.createElement("style");
  style.id = "forest-bottle-spin-style";
  style.textContent = `
    @keyframes forest-bottle-spin-clockwise {
      from { transform: rotate(0deg); }
      to { transform: rotate(1440deg); }
    }

    .bottle-stage.is-spinning .bottle {
      animation: forest-bottle-spin-clockwise 2600ms
        cubic-bezier(0.12, 0.72, 0.22, 1) both !important;
      transform-origin: center center;
    }
  `;
  document.head.append(style);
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

async function renderTurnPlayer(player) {
  if (turnPhotoUrl) {
    URL.revokeObjectURL(turnPhotoUrl);
    turnPhotoUrl = null;
  }

  let photoUrl = null;

  if (player?.photoId) {
    try {
      const blob = await getPlayerPhoto(player.id);

      if (blob) {
        turnPhotoUrl = URL.createObjectURL(blob);
        photoUrl = turnPhotoUrl;
      }
    } catch (error) {
      console.warn("Unable to load turn player photo:", error);
    }
  }

  renderPlayerReveal({ ...player, photoUrl });
}

async function refreshPlayerRoster() {
  rosterPhotoUrls.forEach(url => URL.revokeObjectURL(url));
  rosterPhotoUrls = [];
  const players = await getPlayers();
  const roster = document.querySelector("[data-player-roster]");
  const count = document.querySelector("[data-player-count]");
  const startButton = document.querySelector(
    '[data-action="start-game"]'
  );

  const locked = state.activeSessionExists;
  const consentCategories = [
    ["intimate", "Intimate"],
    ["flirty", "Flirty / Romantic"],
    ["sexual", "Sexual"]
  ];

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
      for (const player of players) {
        const row = document.createElement("section");
        row.className = "setup-player-row";
        row.style.display = "grid";
        row.style.gap = "0.75rem";

        const heading = document.createElement("div");
        heading.className = "setup-player-heading";
        heading.style.display = "flex";
        heading.style.alignItems = "center";
        heading.style.gap = "0.75rem";

        const photo = document.createElement("img");
        photo.className = "setup-player-photo";
        photo.alt = `Photo of ${player.name}`;
        photo.hidden = true;

        const photoPlaceholder = document.createElement("span");
        photoPlaceholder.className = "setup-player-photo-placeholder";
        photoPlaceholder.textContent = "✧";
        photoPlaceholder.setAttribute("aria-hidden", "true");

        const identity = document.createElement("div");
        identity.className = "setup-player-identity";

        const name = document.createElement("strong");
        name.textContent = player.name;
        identity.append(name);

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "text-button";
        removeButton.dataset.action = "remove-player";
        removeButton.dataset.playerId = player.id;
        removeButton.textContent = "Remove";
        removeButton.disabled = locked;
        heading.append(photo, photoPlaceholder, identity);

        const photoControls = document.createElement("div");
        photoControls.className = "setup-player-photo-controls";

        const photoInput = document.createElement("input");
        photoInput.type = "file";
        photoInput.accept = "image/*";
        photoInput.dataset.playerPhotoUpload = player.id;
        photoInput.setAttribute(
          "aria-label",
          `Choose a photo for ${player.name}`
        );
        photoInput.disabled = locked;

        const photoLabel = document.createElement("label");
        photoLabel.className = "text-button player-photo-upload";
        photoLabel.textContent = "Choose photo";
        photoLabel.append(photoInput);

        const cameraInput = document.createElement("input");
        cameraInput.type = "file";
        cameraInput.accept = "image/*";
        cameraInput.capture = "user";
        cameraInput.dataset.playerPhotoUpload = player.id;
        cameraInput.setAttribute(
          "aria-label",
          `Take a photo for ${player.name}`
        );
        cameraInput.disabled = locked;
        cameraInput.style.position = "absolute";
        cameraInput.style.width = "1px";
        cameraInput.style.height = "1px";
        cameraInput.style.opacity = "0";
        cameraInput.style.pointerEvents = "none";

        const cameraButton = document.createElement("button");
        cameraButton.type = "button";
        cameraButton.className = "text-button player-photo-upload";
        cameraButton.textContent = "Take Photo";
        cameraButton.disabled = locked;
        cameraButton.addEventListener("click", () => {
          showCameraWarning(cameraInput);
        });

        photoControls.append(photoLabel, cameraInput, cameraButton);

        if (player.photoId) {
          const removePhoto = document.createElement("button");
          removePhoto.type = "button";
          removePhoto.className = "text-button";
          removePhoto.dataset.action = "remove-player-photo";
          removePhoto.dataset.playerId = player.id;
          removePhoto.textContent = "Remove photo";
          removePhoto.disabled = locked;
          photoControls.append(removePhoto);
        }

        heading.append(photoControls, removeButton);

        if (player.photoId) {
          try {
            const blob = await getPlayerPhoto(player.id);
            if (blob) {
              const url = URL.createObjectURL(blob);
              rosterPhotoUrls.push(url);
              photo.src = url;
              photo.hidden = false;
              photoPlaceholder.hidden = true;
            }
          } catch (error) {
            console.warn("Unable to load player photo:", error);
          }
        }

        const partnerLabel = document.createElement("label");
        partnerLabel.className = "player-partner-control";
        partnerLabel.style.display = "grid";
        partnerLabel.style.gap = "0.35rem";
        partnerLabel.textContent = "Assigned partner";

        const partnerSelect = document.createElement("select");
        partnerSelect.dataset.playerSetting = "";
        partnerSelect.dataset.playerId = player.id;
        partnerSelect.dataset.setting = "partnerId";
        partnerSelect.setAttribute(
          "aria-label",
          `Assigned partner for ${player.name}`
        );
        partnerSelect.disabled = locked;
        partnerSelect.style.width = "100%";

        const noPartner = document.createElement("option");
        noPartner.value = "";
        noPartner.textContent = "No assigned partner";
        partnerSelect.append(noPartner);

        players
          .filter(candidate => candidate.id !== player.id)
          .forEach(candidate => {
            const option = document.createElement("option");
            option.value = candidate.id;
            option.textContent = candidate.name;
            partnerSelect.append(option);
          });

        partnerSelect.value = player.partnerId || "";
        partnerLabel.append(partnerSelect);

        const consentGroup = document.createElement("fieldset");
        consentGroup.className = "player-consent-controls";
        consentGroup.style.display = "flex";
        consentGroup.style.flexWrap = "wrap";
        consentGroup.style.gap = "0.75rem 1rem";
        consentGroup.style.margin = "0";
        consentGroup.style.padding = "0.75rem";

        const consentLegend = document.createElement("legend");
        consentLegend.textContent = "Consent for sensitive categories";
        consentGroup.append(consentLegend);

        consentCategories.forEach(([category, labelText]) => {
          const label = document.createElement("label");
          label.className = "player-consent-option";
          label.style.display = "inline-flex";
          label.style.alignItems = "center";
          label.style.gap = "0.4rem";

          const checkbox = document.createElement("input");
          checkbox.type = "checkbox";
          checkbox.dataset.playerSetting = "";
          checkbox.dataset.playerId = player.id;
          checkbox.dataset.setting = category;
          checkbox.checked = player.consent?.[category] === true;
          checkbox.disabled = locked;
          checkbox.setAttribute(
            "aria-label",
            `${labelText} consent for ${player.name}`
          );

          const text = document.createElement("span");
          text.textContent = labelText;

          label.append(checkbox, text);
          consentGroup.append(label);
        });

        const hint = document.createElement("p");
        hint.className = "player-consent-hint";
        hint.style.margin = "0";
        hint.style.fontSize = "0.875rem";
        hint.style.opacity = "0.8";
        hint.textContent =
          "Each participant must opt in before a sensitive challenge can include them.";

        row.append(heading, partnerLabel, consentGroup, hint);
        roster.append(row);
      }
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

async function showSelectedPlayer(player, turn, spin = false) {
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
    await renderTurnPlayer(player);
    renderChallengeTypeSelection();
    return;
  }

  setBottleSpinning(true);

  state.spinTimer = window.setTimeout(async () => {
    state.spinTimer = null;

    if (state.endGameBusy) {
      setBottleSpinning(false);
      return;
    }

    setBottleSpinning(false);
    await renderTurnPlayer(player);
    renderChallengeTypeSelection();
  }, 2600);
}

async function showPresentedChallenge(result) {
  if (!result?.prompt || !result?.player) {
    throw new Error("The selected challenge could not be displayed.");
  }

  clearTimers();
  await renderTurnPlayer(result.player);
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
    await showPresentedChallenge(result);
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

  await showSelectedPlayer(result.player, result.turn, true);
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
  await renderTurnPlayer(current.player);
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
    await showPresentedChallenge(result);
    return true;
  }

  if (turn.phase === "presented") {
    await showPresentedChallenge(current);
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

function showCameraWarning(cameraInput) {
  const overlay = document.createElement("div");
  overlay.className = "camera-warning-overlay";
  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    zIndex: "10000",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "1rem",
    background: "rgba(0, 0, 0, 0.75)"
  });

  const dialog = document.createElement("section");
  dialog.className = "camera-warning-dialog";
  dialog.setAttribute("role", "alertdialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.style.width = "min(100%, 30rem)";
  dialog.style.padding = "1.5rem";
  dialog.style.borderRadius = "0.75rem";
  dialog.style.background = "var(--panel, #171b16)";
  dialog.style.color = "var(--text, #fff)";
  dialog.style.border = "1px solid var(--accent, #8da56b)";
  dialog.style.boxShadow = "0 1rem 3rem rgba(0, 0, 0, 0.45)";

  const title = document.createElement("h2");
  title.textContent = "Warning!";
  title.style.marginTop = "0";

  const message = document.createElement("p");
  message.textContent =
    "Unexpected Front Facing Camera. No one likes a surprise Front Facing Camera.";

  const actions = document.createElement("div");
  Object.assign(actions.style, {
    display: "flex",
    justifyContent: "flex-end",
    gap: "0.75rem",
    marginTop: "1.25rem"
  });

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "text-button";
  cancelButton.textContent = "Cancel";

  const continueButton = document.createElement("button");
  continueButton.type = "button";
  continueButton.className = "text-button";
  continueButton.textContent = "Continue";

  const closeDialog = () => overlay.remove();
  cancelButton.addEventListener("click", closeDialog);
  overlay.addEventListener("click", event => {
    if (event.target === overlay) closeDialog();
  });

  continueButton.addEventListener("click", async () => {
    closeDialog();
    await openFrontFacingCamera(cameraInput.dataset.playerPhotoUpload);
  });

  actions.append(cancelButton, continueButton);
  dialog.append(title, message, actions);
  overlay.append(dialog);
  document.body.append(overlay);
  continueButton.focus();
}

async function openFrontFacingCamera(playerId) {
  if (!playerId) return;

  if (!navigator.mediaDevices?.getUserMedia) {
    updateSetupStatus("Front-facing camera access is not supported here. Try Choose photo instead.");
    return;
  }

  let stream;
  try {
    // Request the front-facing camera explicitly; do not fall back to the rear camera.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { exact: "user" } }
    });

    const overlay = document.createElement("div");
    overlay.className = "camera-warning-overlay";
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      zIndex: "10000",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "1rem",
      background: "rgba(0, 0, 0, 0.85)"
    });

    const dialog = document.createElement("section");
    dialog.className = "camera-warning-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", "Take player photo");
    Object.assign(dialog.style, {
      width: "min(100%, 32rem)",
      padding: "1rem",
      borderRadius: "0.75rem",
      background: "var(--panel, #171b16)",
      color: "var(--text, #fff)",
      border: "1px solid var(--accent, #8da56b)"
    });

    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.srcObject = stream;
    Object.assign(video.style, {
      display: "block",
      width: "100%",
      maxHeight: "65vh",
      objectFit: "cover",
      borderRadius: "0.5rem",
      transform: "scaleX(-1)"
    });

    const actions = document.createElement("div");
    Object.assign(actions.style, {
      display: "flex",
      justifyContent: "flex-end",
      gap: "0.75rem",
      marginTop: "1rem"
    });

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.className = "text-button";
    cancelButton.textContent = "Cancel";

    const captureButton = document.createElement("button");
    captureButton.type = "button";
    captureButton.className = "text-button";
    captureButton.textContent = "Capture photo";

    const stopCamera = () => {
      stream.getTracks().forEach(track => track.stop());
      video.srcObject = null;
      overlay.remove();
    };

    cancelButton.addEventListener("click", stopCamera);
    overlay.addEventListener("click", event => {
      if (event.target === overlay) stopCamera();
    });

    captureButton.addEventListener("click", async () => {
      if (!video.videoWidth || !video.videoHeight) {
        updateSetupStatus("The camera is still starting. Try again in a moment.");
        return;
      }

      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d");
      if (!context) {
        updateSetupStatus("Unable to capture the camera image.");
        return;
      }

      // Mirror the saved image to match the front-camera preview.
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(async blob => {
        if (!blob) {
          updateSetupStatus("Unable to capture the camera image.");
          return;
        }

        try {
          captureButton.disabled = true;
          const photo = new File([blob], `player-${playerId}.jpg`, {
            type: "image/jpeg",
            lastModified: Date.now()
          });
          await setPlayerPhoto(playerId, photo);
          stopCamera();
          await refreshPlayerRoster();
          updateSetupStatus("Player photo saved.");
        } catch (error) {
          captureButton.disabled = false;
          console.error("Unable to save camera photo:", error);
          updateSetupStatus(error.message || "Unable to save player photo.");
        }
      }, "image/jpeg", 0.92);
    });

    actions.append(cancelButton, captureButton);
    dialog.append(video, actions);
    overlay.append(dialog);
    document.body.append(overlay);
    await video.play();
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    console.error("Unable to open front-facing camera:", error);
    updateSetupStatus(
      error?.name === "NotAllowedError"
        ? "Camera permission was denied. Allow camera access and try again."
        : "Unable to open the front-facing camera on this device."
    );
  }
}

async function handlePlayerPhotoUpload(event) {
  const input = event.target;
  if (
    !(input instanceof HTMLInputElement) ||
    !input.matches("[data-player-photo-upload]")
  ) {
    return;
  }

  const file = input.files?.[0];
  const playerId = input.dataset.playerPhotoUpload;
  if (!file || !playerId) return;

  if (state.activeSessionExists) {
    updateSetupStatus("Player photos cannot be changed during an active game.");
    await refreshPlayerRoster();
    return;
  }

  try {
    input.disabled = true;
    await setPlayerPhoto(playerId, file);
    await refreshPlayerRoster();
    updateSetupStatus("Player photo saved.");
  } catch (error) {
    console.error("Unable to save player photo:", error);
    updateSetupStatus(error.message || "Unable to save player photo.");
  }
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
  await showPresentedChallenge(result);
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

  state.endGameBusy = true;
  hideEndGameConfirmation();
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

    const remainingSession = await getActiveSession();

    if (remainingSession) {
      throw new Error(
        "The game could not be ended. The active session is still saved."
      );
    }

    state.activeSessionExists = false;
    setResumeAvailable(false);
    window.dispatchEvent(new Event("forest-game-ended"));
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
          "You have an unfinished game. Resume it or end it before starting a new game."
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

    case "remove-player-photo": {
      if (state.activeSessionExists) {
        updateSetupStatus("Player photos cannot be changed during an active game.");
        return;
      }
      await removePlayerPhoto(details.playerId || details.control?.dataset.playerId);
      await refreshPlayerRoster();
      updateSetupStatus("Player photo removed.");
      break;
    }

    case "player-setting-change": {
      if (state.activeSessionExists) {
        updateSetupStatus(
          "Player settings cannot be changed during an active game."
        );
        await refreshPlayerRoster();
        return;
      }

      const playerId = details.playerId;
      const setting = details.setting;

      if (!playerId || !setting) return;

      if (setting === "partnerId") {
        await setPlayerPartner(playerId, details.value || null);
      } else if (["intimate", "flirty", "sexual"].includes(setting)) {
        await setPlayerConsent(playerId, setting, details.value === true);
      } else {
        return;
      }

      await refreshPlayerRoster();
      updateSetupStatus("Player settings updated.");
      break;
    }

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
      showEndGameConfirmation();
      break;

    case "confirm-end-game":
      await endGame();
      break;

    case "cancel-end-game":
      hideEndGameConfirmation();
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

  installBottleSpinAnimation();
  document.addEventListener("change", handlePlayerPhotoUpload);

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
  document.removeEventListener("change", handlePlayerPhotoUpload);
  rosterPhotoUrls.forEach(url => URL.revokeObjectURL(url));
  rosterPhotoUrls = [];

  if (turnPhotoUrl) {
    URL.revokeObjectURL(turnPhotoUrl);
    turnPhotoUrl = null;
  }

  state.initialized = false;
}

initializeApp();
