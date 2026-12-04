
import {
  getRecord,
  getAllRecords,
  saveRecord,
  deleteRecord,
  runTransaction
} from "./database.js";

const ACTIVE_SESSION_ID = "active";
const REPLAY_SNAPSHOT_ID = "latest";

function createSessionId() {
  if (globalThis.crypto?.randomUUID) {
    return `session_${crypto.randomUUID()}`;
  }

  throw new Error("Secure session ID generation is unavailable.");
}

function createEmptySession(configuration = {}) {
  const timestamp = Date.now();

  return {
    id: ACTIVE_SESSION_ID,
    sessionId: createSessionId(),
    status: "active",
    configuration: { ...configuration },
    completedTurns: 0,
    currentTurn: null,
    history: [],
    playerCooldowns: {},
    promptCooldowns: {},
    personalPromptHistory: {},
    createdAt: timestamp,
    updatedAt: timestamp
  };
}

function validateSession(session) {
  if (!session || typeof session !== "object") {
    throw new Error("A valid session is required.");
  }

  if (session.id !== ACTIVE_SESSION_ID) {
    throw new Error("Invalid active session ID.");
  }

  if (
    typeof session.sessionId !== "string" ||
    !session.sessionId
  ) {
    throw new Error("The session ID is missing.");
  }

  if (!Array.isArray(session.history)) {
    throw new Error("Session history must be an array.");
  }

  if (
    session.completedTurns !== undefined &&
    (!Number.isInteger(session.completedTurns) ||
      session.completedTurns < 0)
  ) {
    throw new Error("Invalid completed turn count.");
  }

  return true;
}

function normalizeSession(session) {
  const history = Array.isArray(session.history)
    ? session.history
    : [];

  return {
    ...session,
    completedTurns: Number.isInteger(session.completedTurns)
      ? session.completedTurns
      : history.length,
    currentTurn: session.currentTurn || null,
    history,
    playerCooldowns: session.playerCooldowns || {},
    promptCooldowns: session.promptCooldowns || {},
    personalPromptHistory: session.personalPromptHistory || {},
    configuration: session.configuration || {}
  };
}

function isDuplicateSessionError(error) {
  return error?.name === "ConstraintError";
}

function duplicateSessionMessage() {
  return new Error(
    "An active game already exists. Finish or discard it before starting another."
  );
}

export async function getActiveSession() {
  const session = await getRecord(
    "sessions",
    ACTIVE_SESSION_ID
  );

  return session ? normalizeSession(session) : null;
}

export async function createActiveSession(configuration = {}) {
  const session = createEmptySession(configuration);

  try {
    await runTransaction(
      ["sessions"],
      "readwrite",
      stores => {
        stores.sessions.add(session);
      }
    );
  } catch (error) {
    if (isDuplicateSessionError(error)) {
      throw duplicateSessionMessage();
    }

    throw error;
  }

  return session;
}

export async function saveActiveSession(session) {
  validateSession(session);

  const updated = normalizeSession({
    ...session,
    updatedAt: Date.now()
  });

  await saveRecord("sessions", updated);

  return updated;
}

export async function updateActiveSession(changes = {}) {
  if (!changes || typeof changes !== "object") {
    throw new Error("Session changes must be an object.");
  }

  const existing = await getActiveSession();

  if (!existing) {
    throw new Error("There is no active game.");
  }

  const updated = {
    ...existing,
    ...changes,
    id: ACTIVE_SESSION_ID,
    sessionId: existing.sessionId,
    updatedAt: Date.now()
  };

  return saveActiveSession(updated);
}

export async function deleteActiveSession() {
  await deleteRecord("sessions", ACTIVE_SESSION_ID);
}

export async function getReplaySnapshot() {
  return getRecord("replay", REPLAY_SNAPSHOT_ID);
}

export async function saveReplaySnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") {
    throw new Error("A valid replay snapshot is required.");
  }

  const replay = {
    ...snapshot,
    id: REPLAY_SNAPSHOT_ID,
    savedAt: Date.now()
  };

  await saveRecord("replay", replay);

  return replay;
}

export async function clearReplaySnapshot() {
  await deleteRecord("replay", REPLAY_SNAPSHOT_ID);
}

export async function finishActiveSession(snapshot = {}) {
  if (!snapshot || typeof snapshot !== "object") {
    throw new Error("A valid final snapshot is required.");
  }

  const activeSession = await getActiveSession();

  if (!activeSession) {
    throw new Error("There is no active game to finish.");
  }

  const [
    players,
    photos,
    settings,
    customPrompts
  ] = await Promise.all([
    getAllRecords("players"),
    getAllRecords("photos"),
    getAllRecords("settings"),
    getAllRecords("customPrompts")
  ]);

  const finishedAt = Date.now();

  const replay = {
    ...activeSession,
    ...snapshot,
    id: REPLAY_SNAPSHOT_ID,
    status: "finished",
    players,
    photos,
    settings,
    customPrompts,
    finishedAt,
    savedAt: finishedAt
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
  const session = createEmptySession(configuration);

  try {
    await runTransaction(
      ["sessions", "replay"],
      "readwrite",
      stores => {
        stores.sessions.add(session);
        stores.replay.delete(REPLAY_SNAPSHOT_ID);
      }
    );
  } catch (error) {
    if (isDuplicateSessionError(error)) {
      throw duplicateSessionMessage();
    }

    throw error;
  }

  return session;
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
  const [activeSession, replaySnapshot] = await Promise.all([
    getActiveSession(),
    getReplaySnapshot()
  ]);

  return {
    hasActiveSession: Boolean(activeSession),
    hasReplaySnapshot: Boolean(replaySnapshot),
    activeSession,
    replaySnapshot
  };
}
