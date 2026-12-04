
import {
  getActiveSession,
  saveActiveSession
} from "./session.js";

const PLAYER_COOLDOWN_TURNS = 3;
const PROMPT_COOLDOWN_TURNS = 15;

function uniqueIds(ids = []) {
  return [
    ...new Set(
      ids.filter(id => typeof id === "string" && id.length > 0)
    )
  ];
}

function ensureSessionData(session) {
  session.playerCooldowns ||= {};
  session.promptCooldowns ||= {};
  session.personalPromptHistory ||= {};
  session.history ||= [];
  session.completedTurns ||= 0;

  return session;
}

function getUnseenPrompts(prompts, playerId, session) {
  const seen = new Set(
    session.personalPromptHistory[playerId] || []
  );

  return prompts.filter(prompt => !seen.has(prompt.id));
}

export async function getCompletedTurns() {
  const session = await getActiveSession();

  return session?.completedTurns || 0;
}

export async function getCooldownState() {
  const session = await getActiveSession();

  if (!session) {
    return {
      completedTurns: 0,
      playerCooldowns: {},
      promptCooldowns: {},
      personalPromptHistory: {}
    };
  }

  return {
    completedTurns: session.completedTurns || 0,
    playerCooldowns: session.playerCooldowns || {},
    promptCooldowns: session.promptCooldowns || {},
    personalPromptHistory: session.personalPromptHistory || {}
  };
}

export async function recordChallengePresented(
  prompt,
  visiblePlayerIds = []
) {
  if (!prompt?.id) {
    throw new Error("A valid prompt is required.");
  }

  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  ensureSessionData(session);

  const turn = session.currentTurn;

  if (turn.promptId !== prompt.id) {
    throw new Error("The displayed prompt does not match the active turn.");
  }

  if (turn.promptPresented || turn.completed) {
    throw new Error("This challenge has already been presented.");
  }

  const playerIds = uniqueIds([
    turn.playerId,
    ...(turn.participantIds || []),
    ...visiblePlayerIds
  ]);

  const existingExpiry =
    session.promptCooldowns[prompt.id]?.expiresAtCompletedTurn;

  session.promptCooldowns[prompt.id] = {
    presentedAtCompletedTurn: session.completedTurns,
    expiresAtCompletedTurn:
      Number.isFinite(existingExpiry) &&
      existingExpiry > session.completedTurns
        ? existingExpiry
        : session.completedTurns + PROMPT_COOLDOWN_TURNS
  };

  for (const playerId of playerIds) {
    const history =
      session.personalPromptHistory[playerId] || [];

    if (!history.includes(prompt.id)) {
      session.personalPromptHistory[playerId] = [
        ...history,
        prompt.id
      ];
    }
  }

  turn.visiblePlayerIds = playerIds;
  turn.promptPresented = true;
  turn.phase = "presented";
  turn.presentedAt = Date.now();

  await saveActiveSession(session);

  return session;
}

export async function getPromptsOutsideGlobalCooldown(prompts) {
  if (!Array.isArray(prompts)) {
    return [];
  }

  const session = await getActiveSession();

  if (!session) {
    return prompts;
  }

  const completedTurns = session.completedTurns || 0;
  const cooldowns = session.promptCooldowns || {};

  return prompts.filter(prompt => {
    const cooldown = cooldowns[prompt.id];

    return (
      !cooldown ||
      !Number.isFinite(cooldown.expiresAtCompletedTurn) ||
      completedTurns >= cooldown.expiresAtCompletedTurn
    );
  });
}

export async function getPromptsOutsidePersonalHistory(
  prompts,
  playerId
) {
  if (!Array.isArray(prompts)) {
    return [];
  }

  if (!playerId) {
    throw new Error("A player ID is required.");
  }

  const session = await getActiveSession();

  if (!session) {
    return prompts;
  }

  return getUnseenPrompts(prompts, playerId, session);
}

export async function getAvailablePrompts(prompts, playerId) {
  if (!Array.isArray(prompts)) {
    return [];
  }

  const [unseen, outsideGlobalCooldown] = await Promise.all([
    getPromptsOutsidePersonalHistory(prompts, playerId),
    getPromptsOutsideGlobalCooldown(prompts)
  ]);

  const globallyAvailableIds = new Set(
    outsideGlobalCooldown.map(prompt => prompt.id)
  );

  return unseen.filter(prompt =>
    globallyAvailableIds.has(prompt.id)
  );
}

export async function getPromptSelectionPool(prompts, playerId) {
  if (!Array.isArray(prompts) || prompts.length === 0) {
    return [];
  }

  const session = await getActiveSession();

  if (!session) {
    return prompts;
  }

  const unseen = getUnseenPrompts(
    prompts,
    playerId,
    ensureSessionData(session)
  );

  if (unseen.length === 0) {
    return [];
  }

  const completedTurns = session.completedTurns || 0;
  const cooldowns = session.promptCooldowns || {};

  const available = unseen.filter(prompt => {
    const expiry = cooldowns[prompt.id]?.expiresAtCompletedTurn;

    return (
      !Number.isFinite(expiry) ||
      completedTurns >= expiry
    );
  });

  if (available.length > 0) {
    return available;
  }

  const earliestExpiry = Math.min(
    ...unseen.map(prompt => {
      const expiry = cooldowns[prompt.id]?.expiresAtCompletedTurn;

      return Number.isFinite(expiry)
        ? expiry
        : completedTurns;
    })
  );

  return unseen.filter(prompt => {
    const expiry = cooldowns[prompt.id]?.expiresAtCompletedTurn;

    return (
      (Number.isFinite(expiry) ? expiry : completedTurns) ===
      earliestExpiry
    );
  });
}

export async function resetPersonalPromptHistory(playerId) {
  if (!playerId) {
    throw new Error("A player ID is required.");
  }

  const session = await getActiveSession();

  if (!session) {
    throw new Error("There is no active game.");
  }

  ensureSessionData(session);
  session.personalPromptHistory[playerId] = [];

  await saveActiveSession(session);

  return session.personalPromptHistory[playerId];
}

export async function completeTurn(result = "complete") {
  if (!["complete", "pass"].includes(result)) {
    throw new Error("Turn result must be complete or pass.");
  }

  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  ensureSessionData(session);

  const turn = session.currentTurn;

  if (!turn.playerId) {
    throw new Error("The active turn has no selected player.");
  }

  if (!turn.promptPresented) {
    throw new Error("A challenge must be presented before the turn can end.");
  }

  if (turn.completed) {
    throw new Error("This turn has already been completed.");
  }

  const completedTurns = session.completedTurns + 1;

  session.completedTurns = completedTurns;

  session.playerCooldowns[turn.playerId] = {
    lastSelectedTurn: completedTurns,
    availableAgainAt:
      completedTurns + PLAYER_COOLDOWN_TURNS
  };

  turn.completed = true;
  turn.phase = "completed";
  turn.result = result;
  turn.completedAt = Date.now();

  session.history.push({
    turnNumber: turn.turnNumber || completedTurns,
    completedTurn: completedTurns,
    playerId: turn.playerId,
    promptId: turn.promptId,
    type: turn.type,
    participantIds: uniqueIds(turn.participantIds || []),
    visiblePlayerIds: uniqueIds(turn.visiblePlayerIds || []),
    result,
    completedAt: turn.completedAt
  });

  await saveActiveSession(session);

  return session;
}

export async function getPlayerCooldownRemaining(playerId) {
  if (!playerId) {
    return 0;
  }

  const session = await getActiveSession();

  if (!session) {
    return 0;
  }

  const cooldown = session.playerCooldowns?.[playerId];

  if (!cooldown) {
    return 0;
  }

  const lastSelectedTurn = Number(cooldown.lastSelectedTurn);

  if (!Number.isFinite(lastSelectedTurn)) {
    return 0;
  }

  return Math.max(
    0,
    PLAYER_COOLDOWN_TURNS -
      (session.completedTurns - lastSelectedTurn)
  );
}

export function getCooldownRules() {
  return {
    playerCooldownTurns: PLAYER_COOLDOWN_TURNS,
    promptCooldownTurns: PROMPT_COOLDOWN_TURNS,
    passingCountsAsCompletedTurn: true,
    promptCooldownStartsWhenPresented: true,
    personalPromptHistoryResetsWhenExhausted: true
  };
}
