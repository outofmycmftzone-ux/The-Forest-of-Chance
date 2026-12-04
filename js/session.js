import {
  getRecord,
  saveRecord,
  deleteRecord,
  runTransaction
} from "./database.js";

const ACTIVE_SESSION_ID = "active";
const REPLAY_SNAPSHOT_ID = "latest";

function createId() {
  if (crypto.randomUUID) {
    return `session_${crypto.randomUUID()}`;
  }

  return `session_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function validateSession(session) {
  if (!session || typeof session !== "object") {
    throw new Error("Invalid session data.");
  }

  if (!session.id || !session.status) {
    throw new Error("Session is missing required information.");
  }

  return session;
}

export async function getActiveSession() {
  return getRecord("sessions", ACTIVE_SESSION_ID);
}

export async function createActiveSession(configuration = {}) {
  const existing = await getActiveSession();

  if (existing) {
    throw new Error("An active game already exists.");
  }

  const timestamp = Date.now();

  const session = {
    id: ACTIVE_SESSION_ID,
    sessionId: createId(),
    status: "active",
    configuration,
    currentTurn: null,
    history: [],
    playerCooldowns: {},
    promptCooldowns: {},
    personalPromptHistory: {},
    createdAt: timestamp,
    updatedAt: timestamp
  };

  await saveRecord("sessions", session);

  return session;
}

export async function saveActiveSession(session) {
  validateSession(session);

  if (session.id !== ACTIVE_SESSION_ID) {
    throw new Error("Cannot save an invalid active session.");
  }

  const updated = {
    ...session,
    updatedAt: Date.now()
  };

  await saveRecord("sessions", updated);

  return updated;
}

export async function updateActiveSession(changes) {
  const existing = await getActiveSession();

  if (!existing) {
    throw new Error("There is no active game to update.");
  }

  const updated = {
    ...existing,
    ...changes,
    id: ACTIVE_SESSION_ID,
    updatedAt: Date.now()
  };

  await saveRecord("sessions", updated);

  return updated;
}

export async function deleteActiveSession() {
  await deleteRecord("sessions", ACTIVE_SESSION_ID);
}

export async function getReplaySnapshot() {
  return getRecord("replay", REPLAY_SNAPSHOT_ID);
}

export async function saveReplaySnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") {
    throw new Error("Invalid replay snapshot.");
  }

  const record = {
    ...snapshot,
    id: REPLAY_SNAPSHOT_ID,
    savedAt: Date.now()
  };

  await saveRecord("replay", record);

  return record;
}

export async function clearReplaySnapshot() {
  await deleteRecord("replay", REPLAY_SNAPSHOT_ID);
}

export async function finishActiveSession(snapshot) {
  if (!snapshot || typeof snapshot !== "object") {
    throw new Error("A valid replay snapshot is required.");
  }

  const activeSession = await getActiveSession();

  if (!activeSession) {
    throw new Error("There is no active game to finish.");
  }

  const replay = {
    ...snapshot,
    id: REPLAY_SNAPSHOT_ID,
    savedAt: Date.now()
  };

  await runTransaction(
    ["sessions", "replay"],
    "readwrite",
    stores => {
      stores.replay.put(replay);
      stores.sessions.delete(ACTIVE_SESSION_ID);
    }
  );

  return replay;
}

export async function startNewGame(configuration = {}) {
  const existing = await getActiveSession();

  if (existing) {
    throw new Error("An active game must be finished or discarded first.");
  }

  await clearReplaySnapshot();

  return createActiveSession(configuration);
}

export async function discardGameData() {
  await runTransaction(
    ["sessions", "replay"],
    "readwrite",
    stores => {
      stores.sessions.delete(ACTIVE_SESSION_ID);
      stores.replay.delete(REPLAY_SNAPSHOT_ID);
    }
  );
}

export async function getSessionStatus() {
  const activeSession = await getActiveSession();
  const replaySnapshot = await getReplaySnapshot();

  return {
    hasActiveSession: Boolean(activeSession),
    hasReplaySnapshot: Boolean(replaySnapshot),
    activeSession,
    replaySnapshot
  };
}