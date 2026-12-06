import { getSetup, setPackEnabled } from "./setup.js";
import { getActiveSession } from "./session.js";

const PACK_IDS = ["classic", "unfiltered"];
const UNUSED_PACK_IDS = ["intimate", "wildcard"];

function getControls() {
  return PACK_IDS
    .map(packId => document.querySelector(`[data-pack-setting="${packId}"]`))
    .filter(Boolean);
}

function setStatus(message) {
  const status = document.querySelector("[data-setup-status]");

  if (status) {
    status.textContent = message || "";
  }
}

function setPackControlsDisabled(disabled) {
  getControls().forEach(control => {
    control.disabled = disabled;
  });
}

async function renderPackControls() {
  const setup = await getSetup();

  getControls().forEach(control => {
    control.checked = setup.packs[control.dataset.packSetting] === true;
  });
}

async function refreshPackControls() {
  const activeSession = await getActiveSession();

  setPackControlsDisabled(Boolean(activeSession));
  await renderPackControls();

  if (activeSession) {
    setStatus("Pack choices are locked while a game is active.");
  } else {
    setStatus("Game ended. Choose your content packs for the next game.");
  }
}

async function handleGameEnded() {
  try {
    await refreshPackControls();
  } catch (error) {
    console.error("Unable to refresh pack controls after ending the game:", error);
    setStatus(error.message || "Unable to refresh content pack settings.");
    setPackControlsDisabled(true);
  }
}

async function initializePackControls() {
  try {
    for (const packId of UNUSED_PACK_IDS) {
      await setPackEnabled(packId, false);
    }

    const activeSession = await getActiveSession();

    setPackControlsDisabled(Boolean(activeSession));
    await renderPackControls();

    if (activeSession) {
      setStatus("Pack choices are locked while a game is active.");
    }
  } catch (error) {
    console.error("Unable to initialize pack controls:", error);
    setStatus(error.message || "Unable to load content pack settings.");
    setPackControlsDisabled(true);
  }
}

async function handlePackChange(event) {
  const control = event.target;

  if (
    !(control instanceof HTMLInputElement) ||
    !control.matches("[data-pack-setting]")
  ) {
    return;
  }

  try {
    const activeSession = await getActiveSession();

    if (activeSession) {
      await renderPackControls();
      setStatus("Pack choices are locked while a game is active.");
      return;
    }

    const packId = control.dataset.packSetting;
    const enabled = control.checked;
    const otherEnabled = getControls().some(
      other => other !== control && other.checked
    );

    if (!enabled && !otherEnabled) {
      control.checked = true;
      setStatus("Choose at least one content pack.");
      return;
    }

    await setPackEnabled(packId, enabled);
    setStatus("Content pack settings saved.");
  } catch (error) {
    console.error("Unable to save content pack setting:", error);
    await renderPackControls();
    setStatus(error.message || "Unable to save content pack settings.");
  }
}

document.addEventListener("change", handlePackChange);
window.addEventListener("forest-game-ended", handleGameEnded);

initializePackControls();
