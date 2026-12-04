const APP_NAME = "The Forest of Chance";

const state = {
  currentScreen: "home",
  initialized: false
};

const elements = {
  app: document.getElementById("app"),
  home: document.getElementById("screen-home"),
  status: document.getElementById("app-status")
};

function updateStatus(message) {
  if (elements.status) {
    elements.status.textContent = message;
  }
}

function showScreen(screenName) {
  const screens = document.querySelectorAll(".screen");

  screens.forEach(screen => {
    screen.classList.toggle(
      "active",
      screen.id === `screen-${screenName}`
    );
  });

  state.currentScreen = screenName;
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    updateStatus("Offline support is unavailable in this browser.");
    return;
  }

  try {
    await navigator.serviceWorker.register("./service-worker.js");
    updateStatus("The forest awaits.");
  } catch (error) {
    console.error("Service worker registration failed:", error);
    updateStatus("The forest awaits. Offline setup is pending.");
  }
}

async function initializeApp() {
  if (state.initialized) return;

  showScreen("home");
  state.initialized = true;

  document.title = APP_NAME;

  await registerServiceWorker();
}

initializeApp();