
import {
  initializeInterface,
  destroyInterface,
  showScreen,
  showPauseMenu,
  hidePauseMenu,
  setStatus
} from "./interface.js";

import {
  getActiveSession
} from "./session.js";

const APP_NAME = "The Forest of Chance";

const state = {
  initialized: false,
  currentScreen: "home",
  activeSessionExists: false,
  serviceWorkerRegistered: false
};

function updateStatus(message) {
  setStatus(message, "#app-status");
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    updateStatus("Offline support is unavailable in this browser.");
    return false;
  }

  try {
    await navigator.serviceWorker.register("./service-worker.js");

    state.serviceWorkerRegistered = true;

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

function handleAction(action) {
  try {
    switch (action) {
      case "home":
        hidePauseMenu();
        showScreen("home");
        state.currentScreen = "home";
        break;

      case "pause":
        showPauseMenu();
        break;

      case "resume":
        hidePauseMenu();
        break;

      default:
        console.warn(`Unregistered interface action: ${action}`);
        updateStatus("That action is not connected yet.");
    }
  } catch (error) {
    console.error("Interface action failed:", error);
    updateStatus(error.message || "Something went wrong.");
  }
}

export async function initializeApp() {
  if (state.initialized) return;

  document.title = APP_NAME;

  initializeInterface({
    onAction: handleAction
  });

  showScreen("home");
  state.currentScreen = "home";

  state.initialized = true;

  await checkSavedGame();
  await registerServiceWorker();
}

export function getAppState() {
  return {
    ...state
  };
}

export function shutdownApp() {
  destroyInterface();
  state.initialized = false;
}

initializeApp();
