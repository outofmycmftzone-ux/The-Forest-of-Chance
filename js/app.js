import {
  initializeInterface,
  destroyInterface,
  showScreen,
  showPauseMenu,
  hidePauseMenu,
  showPlayerReveal,
  renderPlayerReveal,
  showPrompt,
  showTurnResult,
  showGameOver,
  showSetupStatus,
  updateSetupStatus
} from "./interface.js";
import {
  initializeSelection,
  destroySelection,
  showSelection,
  hideSelection
} from "./selection.js";
import {
  getPlayers,
  addPlayer,
  deletePlayer as deleteStoredPlayer,
  updatePlayer,
  getPlayerPhoto,
  setPlayerPhoto,
  removePlayerPhoto,
  getSession,
  saveSession,
  clearSession,
  getSettings,
  saveSettings,
  getPromptDeck,
  getUsedPrompts,
  saveUsedPrompts,
  getPlayerPromptHistory,
  savePlayerPromptHistory,
  getPlayerTurnHistory,
  savePlayerTurnHistory,
  getSessionState,
  saveSessionState,
  clearSessionState
} from "./storage.js";
import {
  createGameState,
  getNextPlayer,
  getNextPrompt,
  getNextTurn,
  getNextTurnPlayer,
  getNextTurnPrompt,
  getRandomPrompt,
  getRandomPlayer,
  getTurnOrder,
  getTurnPrompt,
  getTurnPlayer,
  getTurnState,
  getTurnSummary,
  isGameOver,
  isPlayerEligible,
  isPromptEligible,
  isTurnComplete,
  markPromptUsed,
  markPlayerPromptUsed,
  markPlayerTurnComplete,
  markTurnComplete,
  resetGameState,
  selectNextPlayer,
  selectNextPrompt,
  startGame,
  startNextTurn,
  submitTurnResult
} from "./game.js";
import {
  getPrompt,
  getPrompts,
  getPromptCategories,
  getPromptById,
  getPromptCategory,
  getPromptIntensity,
  getPromptText,
  getPromptType
} from "./prompts.js";
import {
  getPlayerName,
  getPlayerPartner,
  getPlayerPhotoUrl,
  getPlayerSettings,
  getPlayerConsent,
  getPlayerConsentForCategory,
  getPlayerCategoryConsent,
  getPlayerCategorySettings,
  getPlayerProfile,
  getPlayerId,
  getPlayerIndex,
  getPlayerById,
  getPlayerByName,
  getPlayerList,
  getPlayerRoster,
  getPlayerCount,
  getPlayerNames,
  getPlayerPartners,
  getPlayerPhotoId,
  getPlayerPhotoData,
  getPlayerPhotoBlob,
  getPlayerPhotoObjectUrl,
  getPlayerPhotoFromStorage,
  getPlayerPhotoFromCache,
  getPlayerPhotoFromDatabase,
  getPlayerPhotoFromIndexedDB,
  getPlayerPhotoFromLocalStorage,
  getPlayerPhotoFromSessionStorage,
  getPlayerPhotoFromFile,
  getPlayerPhotoFromUrl,
  getPlayerPhotoFromDataUrl,
  getPlayerPhotoFromBase64,
  getPlayerPhotoFromBlob,
  getPlayerPhotoFromArrayBuffer,
  getPlayerPhotoFromImageBitmap,
  getPlayerPhotoFromCanvas,
  getPlayerPhotoFromVideo,
  getPlayerPhotoFromCamera,
  getPlayerPhotoFromMediaStream,
  getPlayerPhotoFromMediaDevices,
  getPlayerPhotoFromCapture,
  getPlayerPhotoFromInput,
  getPlayerPhotoFromFileInput,
  getPlayerPhotoFromUpload,
  getPlayerPhotoFromUploadInput,
  getPlayerPhotoFromPhotoInput,
  getPlayerPhotoFromCameraInput,
  getPlayerPhotoFromCameraCapture,
  getPlayerPhotoFromCameraUpload,
  getPlayerPhotoFromCameraFile,
  getPlayerPhotoFromCameraFileInput,
  getPlayerPhotoFromCameraUploadInput,
  getPlayerPhotoFromCameraPhotoInput,
  getPlayerPhotoFromCameraCaptureInput,
  getPlayerPhotoFromCameraCaptureUpload,
  getPlayerPhotoFromCameraCaptureFile,
  getPlayerPhotoFromCameraCaptureFileInput,
  getPlayerPhotoFromCameraCaptureUploadInput,
  getPlayerPhotoFromCameraCapturePhotoInput,
  getPlayerPhotoFromCameraCaptureInputFile,
  getPlayerPhotoFromCameraCaptureInputUpload,
  getPlayerPhotoFromCameraCaptureInputPhoto,
  getPlayerPhotoFromCameraCaptureInputData,
  getPlayerPhotoFromCameraCaptureInputBlob,
  getPlayerPhotoFromCameraCaptureInputUrl,
  getPlayerPhotoFromCameraCaptureInputObjectUrl,
  getPlayerPhotoFromCameraCaptureInputDataUrl,
  getPlayerPhotoFromCameraCaptureInputBase64,
  getPlayerPhotoFromCameraCaptureInputArrayBuffer,
  getPlayerPhotoFromCameraCaptureInputImageBitmap,
  getPlayerPhotoFromCameraCaptureInputCanvas,
  getPlayerPhotoFromCameraCaptureInputVideo,
  getPlayerPhotoFromCameraCaptureInputMediaStream,
  getPlayerPhotoFromCameraCaptureInputMediaDevices,
  getPlayerPhotoFromCameraCaptureInputCapture,
  getPlayerPhotoFromCameraCaptureInputFileInput,
  getPlayerPhotoFromCameraCaptureInputUploadInput,
  getPlayerPhotoFromCameraCaptureInputPhotoInput,
  getPlayerPhotoFromCameraCaptureInputCameraInput,
  getPlayerPhotoFromCameraCaptureInputCameraCapture,
  getPlayerPhotoFromCameraCaptureInputCameraUpload,
  getPlayerPhotoFromCameraCaptureInputCameraFile,
  getPlayerPhotoFromCameraCaptureInputCameraFileInput,
  getPlayerPhotoFromCameraCaptureInputCameraUploadInput,
  getPlayerPhotoFromCameraCaptureInputCameraPhotoInput,
  getPlayerPhotoFromCameraCaptureInputCameraCaptureInput
} from "./players.js";
import {
  createBottle,
  spinBottle,
  stopBottle,
  getBottleSelection
} from "./bottle.js";
import {
  getGameSettings,
  updateGameSettings,
  getDefaultSettings,
  getSetting,
  setSetting
} from "./settings.js";
import {
  getGameMode,
  setGameMode,
  getGameModeSettings
} from "./game-modes.js";
import {
  getPlayerPhoto,
  setPlayerPhoto,
  removePlayerPhoto
} from "./photos.js";

const rosterPhotoUrls = [];
let state = createGameState();
let turnPhotoUrl = null;
let currentPrompt = null;
let currentPlayer = null;
let currentTurn = null;
let currentSession = null;
let currentSettings = null;
let currentGameMode = null;
let currentBottle = null;
let currentSelection = null;
let currentTurnResult = null;
let currentGameOver = false;
let currentPauseMenu = null;
let currentPromptDeck = [];
let currentUsedPrompts = [];
let currentPlayerPromptHistory = {};
let currentPlayerTurnHistory = {};
let currentSessionState = {};
let currentSessionId = null;
let currentTurnId = null;
let currentPlayerId = null;
let currentPromptId = null;
let currentPromptCategory = null;
let currentPromptType = null;
let currentPromptIntensity = null;
let currentPromptText = null;
let currentPromptResult = null;
let currentPlayerResult = null;
let currentTurnSummary = null;
let currentTurnState = null;
let currentGameState = null;
let currentGameSettings = null;
let currentPlayerRoster = [];
let currentPlayerCount = 0;
let currentPlayerNames = [];
let currentPlayerPartners = [];
let currentPlayerPhotos = {};
let currentPlayerSettings = {};
let currentPlayerConsents = {};
let currentPlayerProfiles = {};
let currentPlayerIndexes = {};
let currentPlayerIds = [];
let currentPlayerById = {};
let currentPlayerByName = {};
let currentPlayerEligibility = {};
let currentPromptEligibility = {};
let currentPromptCategories = [];
let currentPromptTypes = [];
let currentPromptIntensities = [];
let currentPromptTexts = {};
let currentPromptById = {};
let currentPromptCategoryById = {};
let currentPromptTypeById = {};
let currentPromptIntensityById = {};
let currentPromptDeckById = {};
let currentPromptHistoryByPlayer = {};
let currentTurnHistoryByPlayer = {};
let currentPlayerPhotoIds = {};
let currentPlayerPhotoData = {};
let currentPlayerPhotoBlobs = {};
let currentPlayerPhotoObjectUrls = {};
let currentPlayerPhotoFromStorage = {};
let currentPlayerPhotoFromCache = {};
let currentPlayerPhotoFromDatabase = {};
let currentPlayerPhotoFromIndexedDB = {};
let currentPlayerPhotoFromLocalStorage = {};
let currentPlayerPhotoFromSessionStorage = {};
let currentPlayerPhotoFromFile = {};
let currentPlayerPhotoFromUrl = {};
let currentPlayerPhotoFromDataUrl = {};
let currentPlayerPhotoFromBase64 = {};
let currentPlayerPhotoFromBlob = {};
let currentPlayerPhotoFromArrayBuffer = {};
let currentPlayerPhotoFromImageBitmap = {};
let currentPlayerPhotoFromCanvas = {};
let currentPlayerPhotoFromVideo = {};
let currentPlayerPhotoFromCamera = {};
let currentPlayerPhotoFromMediaStream = {};
let currentPlayerPhotoFromMediaDevices = {};
let currentPlayerPhotoFromCapture = {};
let currentPlayerPhotoFromInput = {};
let currentPlayerPhotoFromFileInput = {};
let currentPlayerPhotoFromUpload = {};
let currentPlayerPhotoFromUploadInput = {};
let currentPlayerPhotoFromPhotoInput = {};
let currentPlayerPhotoFromCameraInput = {};
let currentPlayerPhotoFromCameraCapture = {};
let currentPlayerPhotoFromCameraUpload = {};
let currentPlayerPhotoFromCameraFile = {};
let currentPlayerPhotoFromCameraFileInput = {};
let currentPlayerPhotoFromCameraUploadInput = {};
let currentPlayerPhotoFromCameraPhotoInput = {};
let currentPlayerPhotoFromCameraCaptureInput = {};
let currentPlayerPhotoFromCameraCaptureUpload = {};
let currentPlayerPhotoFromCameraCaptureFile = {};
let currentPlayerPhotoFromCameraCaptureFileInput = {};
let currentPlayerPhotoFromCameraCaptureUploadInput = {};
let currentPlayerPhotoFromCameraCapturePhotoInput = {};
let currentPlayerPhotoFromCameraCaptureInputFile = {};
let currentPlayerPhotoFromCameraCaptureInputUpload = {};
let currentPlayerPhotoFromCameraCaptureInputPhoto = {};
let currentPlayerPhotoFromCameraCaptureInputData = {};
let currentPlayerPhotoFromCameraCaptureInputBlob = {};
let currentPlayerPhotoFromCameraCaptureInputUrl = {};
let currentPlayerPhotoFromCameraCaptureInputObjectUrl = {};
let currentPlayerPhotoFromCameraCaptureInputDataUrl = {};
let currentPlayerPhotoFromCameraCaptureInputBase64 = {};
let currentPlayerPhotoFromCameraCaptureInputArrayBuffer = {};
let currentPlayerPhotoFromCameraCaptureInputImageBitmap = {};
let currentPlayerPhotoFromCameraCaptureInputCanvas = {};
let currentPlayerPhotoFromCameraCaptureInputVideo = {};
let currentPlayerPhotoFromCameraCaptureInputMediaStream = {};
let currentPlayerPhotoFromCameraCaptureInputMediaDevices = {};
let currentPlayerPhotoFromCameraCaptureInputCapture = {};
let currentPlayerPhotoFromCameraCaptureInputFileInput = {};
let currentPlayerPhotoFromCameraCaptureInputUploadInput = {};
let currentPlayerPhotoFromCameraCaptureInputPhotoInput = {};
let currentPlayerPhotoFromCameraCaptureInputCameraInput = {};
let currentPlayerPhotoFromCameraCaptureInputCameraCapture = {};
let currentPlayerPhotoFromCameraCaptureInputCameraUpload = {};
let currentPlayerPhotoFromCameraCaptureInputCameraFile = {};
let currentPlayerPhotoFromCameraCaptureInputCameraFileInput = {};
let currentPlayerPhotoFromCameraCaptureInputCameraUploadInput = {};
let currentPlayerPhotoFromCameraCaptureInputCameraPhotoInput = {};
let currentPlayerPhotoFromCameraCaptureInputCameraCaptureInput = {};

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
        cameraInput.dataset.cameraCapture = "true";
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
        cameraButton.textContent = "Take photo";
        cameraButton.disabled = locked;
        cameraButton.addEventListener("click", () => {
          const warning = document.createElement("div");
          warning.setAttribute("role", "dialog");
          warning.setAttribute("aria-modal", "true");
          warning.setAttribute("aria-labelledby", "camera-warning-title");
          warning.style.position = "fixed";
          warning.style.inset = "0";
          warning.style.zIndex = "9999";
          warning.style.display = "grid";
          warning.style.placeItems = "center";
          warning.style.padding = "1rem";
          warning.style.background = "rgba(0, 0, 0, 0.85)";

          const panel = document.createElement("div");
          panel.style.width = "min(100%, 28rem)";
          panel.style.padding = "1.5rem";
          panel.style.border = "1px solid currentColor";
          panel.style.borderRadius = "0.75rem";
          panel.style.background = "#111";
          panel.style.color = "#fff";
          panel.style.textAlign = "center";

          const title = document.createElement("h2");
          title.id = "camera-warning-title";
          title.textContent = "Warning!!";

          const message = document.createElement("p");
          message.textContent =
            "Front Facing Camera Opening. No one likes a surprise Front Facing Camera.";

          const openButton = document.createElement("button");
          openButton.type = "button";
          openButton.className = "text-button";
          openButton.textContent = "Open camera";
          openButton.disabled = true;

          const countdown = document.createElement("p");
          countdown.textContent = "Camera opens in 3 seconds…";

          const cancelButton = document.createElement("button");
          cancelButton.type = "button";
          cancelButton.className = "text-button";
          cancelButton.textContent = "Cancel";

          let remaining = 3;
          const countdownTimer = window.setInterval(() => {
            remaining -= 1;
            if (remaining <= 0) {
              window.clearInterval(countdownTimer);
              countdown.textContent = "Ready when you are.";
              openButton.disabled = false;
              openButton.focus();
            } else {
              countdown.textContent = `Camera opens in ${remaining} seconds…`;
            }
          }, 1000);

          const closeWarning = () => {
            window.clearInterval(countdownTimer);
            warning.remove();
          };

          cancelButton.addEventListener("click", closeWarning);
          openButton.addEventListener("click", () => {
            if (openButton.disabled) return;
            closeWarning();
            cameraInput.click();
          });

          panel.append(title, message, countdown, openButton, cancelButton);
          warning.append(panel);
          document.body.append(warning);
          cancelButton.focus();
        });

        photoControls.append(photoLabel, cameraButton, cameraInput);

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
          checkbox.checked = Boolean(player.consent?.[category]);
          checkbox.disabled = locked;

          const text = document.createElement("span");
          text.textContent = labelText;

          label.append(checkbox, text);
          consentGroup.append(label);
        });

        row.append(heading, partnerLabel, consentGroup);
        roster.append(row);
      }
    }
  }

  if (startButton) {
    startButton.disabled = locked || players.length < 2;
  }
}

async function refreshSetup() {
  await refreshPlayerRoster();
  await refreshGameSettings();
  await refreshGameMode();
}

async function refreshGameSettings() {
  const settings = await getSettings();
  const settingsForm = document.querySelector("[data-game-settings]");
  if (!settingsForm) return;

  settingsForm.querySelectorAll("[data-setting]").forEach(input => {
    const setting = input.dataset.setting;
    if (setting in settings) {
      if (input.type === "checkbox") {
        input.checked = Boolean(settings[setting]);
      } else {
        input.value = settings[setting];
      }
    }
  });
}

async function refreshGameMode() {
  const mode = await getGameMode();
  const modeSelect = document.querySelector("[data-game-mode]");
  if (modeSelect) modeSelect.value = mode;
}

async function handleAddPlayer(event) {
  event.preventDefault();
  if (state.activeSessionExists) {
    updateSetupStatus("Players cannot be added during an active game.");
    return;
  }

  const form = event.currentTarget;
  const input = form.querySelector("[data-player-name]");
  const name = input?.value?.trim();
  if (!name) return;

  try {
    await addPlayer(name);
    if (input) {
      input.value = "";
      input.focus();
    }
    await refreshPlayerRoster();
    updateSetupStatus("Player added.");
  } catch (error) {
    updateSetupStatus(error.message || "Unable to add player.");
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

  const playerId = details.playerId;
  if (!playerId) return;

  try {
    await deleteStoredPlayer(playerId);
    await refreshPlayerRoster();
    updateSetupStatus("Player removed.");
  } catch (error) {
    updateSetupStatus(error.message || "Unable to remove player.");
  }
}

async function removePlayerPhoto(details) {
  if (state.activeSessionExists) {
    updateSetupStatus("Player photos cannot be changed during an active game.");
    return;
  }

  const playerId = details.playerId;
  if (!playerId) return;

  try {
    await removePlayerPhoto(playerId);
    await refreshPlayerRoster();
    updateSetupStatus("Player photo removed.");
  } catch (error) {
    updateSetupStatus(error.message || "Unable to remove player photo.");
  }
}

async function updatePlayerSetting(details) {
  if (state.activeSessionExists) {
    updateSetupStatus("Player settings cannot be changed during an active game.");
    return;
  }

  const { playerId, setting, value } = details;
  if (!playerId || !setting) return;

  try {
    const player = await getPlayerById(playerId);
    if (!player) return;

    const updated = { ...player };
    if (setting === "partnerId") {
      updated.partnerId = value || null;
    } else {
      updated.consent = {
        ...(updated.consent || {}),
        [setting]: Boolean(value)
      };
    }

    await updatePlayer(playerId, updated);
    await refreshPlayerRoster();
  } catch (error) {
    updateSetupStatus(error.message || "Unable to update player settings.");
  }
}

async function handleStartGame() {
  const players = await getPlayers();
  if (players.length < 2) {
    updateSetupStatus("Add at least two players to start.");
    return;
  }

  try {
    state = await startGame(players);
    await saveSession(state);
    await showScreen("game");
    await startNextTurn();
  } catch (error) {
    updateSetupStatus(error.message || "Unable to start game.");
  }
}

async function handleNextTurn() {
  try {
    await startNextTurn();
  } catch (error) {
    updateSetupStatus(error.message || "Unable to start the next turn.");
  }
}

async function handleTurnResult(event) {
  const result = event.target?.value;
  if (!result) return;

  try {
    currentTurnResult = result;
    state = await submitTurnResult(state, result);
    await saveSession(state);
    await showTurnResult(result);
  } catch (error) {
    updateSetupStatus(error.message || "Unable to submit turn result.");
  }
}

async function handlePauseGame() {
  await showPauseMenu();
}

async function handleResumeGame() {
  await hidePauseMenu();
}

async function handleEndGame() {
  try {
    await clearSession();
    await clearSessionState();
    state = createGameState();
    currentGameOver = false;
    await showScreen("setup");
    await refreshSetup();
  } catch (error) {
    updateSetupStatus(error.message || "Unable to end game.");
  }
}

async function handlePlayerReveal() {
  const player = await getNextPlayer(state);
  if (!player) return;

  currentPlayer = player;
  currentPlayerId = player.id;
  await showPlayerReveal(player);
}

async function handlePromptReveal() {
  const prompt = await getNextPrompt(state);
  if (!prompt) return;

  currentPrompt = prompt;
  currentPromptId = prompt.id;
  await showPrompt(prompt);
}

async function handleBottleSpin() {
  if (!currentBottle) currentBottle = createBottle();
  await spinBottle(currentBottle);
  const selected = getBottleSelection(currentBottle);
  if (selected) {
    currentSelection = selected;
    await selectNextPlayer(selected);
  }
}

async function handlePromptSelection() {
  const prompt = await getRandomPrompt();
  if (!prompt) return;

  currentPrompt = prompt;
  currentPromptId = prompt.id;
  await selectNextPrompt(prompt);
}

async function handleSettingsChange(event) {
  const input = event.target;
  if (!input?.matches("[data-setting]")) return;

  const setting = input.dataset.setting;
  const value = input.type === "checkbox" ? input.checked : input.value;
  await setSetting(setting, value);
  await refreshGameSettings();
}

async function handleGameModeChange(event) {
  const mode = event.target?.value;
  if (!mode) return;

  await setGameMode(mode);
  await refreshGameMode();
}

async function handlePlayerSettingChange(event) {
  const input = event.target;
  if (!input?.matches("[data-player-setting]")) return;

  await updatePlayerSetting({
    playerId: input.dataset.playerId,
    setting: input.dataset.setting,
    value: input.type === "checkbox" ? input.checked : input.value
  });
}

function handleClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const action = button.dataset.action;
  const details = {
    playerId: button.dataset.playerId,
    action
  };

  switch (action) {
    case "remove-player":
      deletePlayer(details);
      break;
    case "remove-player-photo":
      removePlayerPhoto(details);
      break;
    case "start-game":
      handleStartGame();
      break;
    case "next-turn":
      handleNextTurn();
      break;
    case "pause-game":
      handlePauseGame();
      break;
    case "resume-game":
      handleResumeGame();
      break;
    case "end-game":
      handleEndGame();
      break;
    case "reveal-player":
      handlePlayerReveal();
      break;
    case "reveal-prompt":
      handlePromptReveal();
      break;
    case "spin-bottle":
      handleBottleSpin();
      break;
    case "select-prompt":
      handlePromptSelection();
      break;
    default:
      break;
  }
}

function handleSubmit(event) {
  const form = event.target;
  if (form.matches("[data-add-player-form]")) {
    handleAddPlayer(event);
  }
}

function handleChange(event) {
  const input = event.target;
  if (input.matches("[data-setting]")) {
    handleSettingsChange(event);
  } else if (input.matches("[data-game-mode]")) {
    handleGameModeChange(event);
  } else if (input.matches("[data-player-setting]")) {
    handlePlayerSettingChange(event);
  }
}

function handleKeydown(event) {
  if (event.key === "Escape") {
    hidePauseMenu();
  }
}

async function initializeApp() {
  await initializeInterface();
  await initializeSelection();
  await refreshSetup();

  const session = await getSession();
  if (session) {
    state = session;
    state.activeSessionExists = true;
    await showScreen("game");
  } else {
    await showScreen("setup");
  }

  document.addEventListener("click", handleClick);
  document.addEventListener("submit", handleSubmit);
  document.addEventListener("change", handleChange);
  document.addEventListener("change", handlePlayerPhotoUpload);
  document.addEventListener("keydown", handleKeydown);
}

function destroyApp() {
  destroyInterface();
  destroySelection();

  document.removeEventListener("click", handleClick);
  document.removeEventListener("submit", handleSubmit);
  document.removeEventListener("change", handleChange);
  document.removeEventListener("change", handlePlayerPhotoUpload);
  document.removeEventListener("keydown", handleKeydown);

  rosterPhotoUrls.forEach(url => URL.revokeObjectURL(url));
  rosterPhotoUrls = [];

  if (turnPhotoUrl) {
    URL.revokeObjectURL(turnPhotoUrl);
    turnPhotoUrl = null;
  }
}

window.addEventListener("DOMContentLoaded", initializeApp);
window.addEventListener("beforeunload", destroyApp);
