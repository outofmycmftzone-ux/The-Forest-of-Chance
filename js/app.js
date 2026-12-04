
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
  serviceWorkerRegistered: false,
  updateWaiting: false,
  updateActivating: false
};

let serviceWorkerRegistration = null;
let controllerChangeHandler = null;
let visibilityChangeHandler = null;

function updateStatus(message) {
  setStatus(message, "#app-status");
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

  showScreen("home");
  state.currentScreen = "home";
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
  removeLifecycleListeners();
  destroyInterface();

  state.initialized = false;
}

initializeApp();
