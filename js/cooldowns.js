
import {
  getActiveSession,
  saveActiveSession
} from "./session.js";

const PLAYER_COOLDOWN_TURNS = 3;
const PROMPT_COOLDOWN_TURNS = 15;

function normalizeIdList(ids) {
  if (!Array.isArray(ids)) return [];

  return [...new Set(
    ids.filter(id =>
      typeof id === "string" && id.trim().length > 0
    )
  )];
}

function getCompletedTurns(session) {
  return Number.isInteger(session.completedTurns)
    ? session.completedTurns
    : (session.history || []).length;
}

function getHistoryForPlayer(session, playerId) {
  return normalizeIdList(
    session.personalPromptHistory?.[playerId]
  );
}

function validatePrompts(prompts) {
  if (!Array.isArray(prompts)) {
    throw new Error("Prompts must be supplied as an array.");
  }

  if (prompts.some(prompt => !prompt?.id)) {
    throw new Error("Every prompt must have a valid ID.");
  }
}

async function requireActiveSession() {
  const session = await getActiveSession();

  if (!session) {
    throw new Error("There is no active game.");
  }

  return session;
}

export async function getCooldownState() {
  const session = await requireActiveSession();

  return {
    completedTurns: getCompletedTurns(session),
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

  const session = await requireActiveSession();

  if (
    !session.currentTurn ||
    session.currentTurn.promptId !== prompt.id
  ) {
    throw new Error("The prompt does not match the current turn.");
  }

  if (session.currentTurn.promptPresented) {
    throw new Error("This challenge has already been presented.");
  }

  const completedTurns = getCompletedTurns(session);
  const timestamp = Date.now();

  const viewers = normalizeIdList([
    session.currentTurn.playerId,
    ...(session.currentTurn.participantIds || []),
    ...visiblePlayerIds
  ]);

  const promptCooldowns = {
    ...(session.promptCooldowns || {}),
    [prompt.id]: {
      presentedAtCompletedTurn: completedTurns,
      expiresAtCompletedTurn:
        completedTurns + PROMPT_COOLDOWN_TURNS
    }
  };

  const personalPromptHistory = {
    ...(session.personalPromptHistory || {})
  };

  viewers.forEach(playerId => {
    personalPromptHistory[playerId] = normalizeIdList([
      ...getHistoryForPlayer(session, playerId),
      prompt.id
    ]);
  });

  const updatedSession = {
    ...session,
    currentTurn: {
      ...session.currentTurn,
      phase: "presented",
      promptPresented: true,
      visiblePlayerIds: viewers,
      presentedAt: timestamp
    },
    promptCooldowns,
    personalPromptHistory,
    updatedAt: timestamp
  };

  await saveActiveSession(updatedSession);

  return updatedSession;
}

export async function getPromptsOutsideGlobalCooldown(prompts) {
  validatePrompts(prompts);

  const state = await getCooldownState();

  return prompts.filter(prompt => {
    const cooldown = state.promptCooldowns[prompt.id];

    if (!cooldown) return true;

    const expiry = cooldown.expiresAtCompletedTurn;

    if (!Number.isInteger(expiry)) return true;

    return state.completedTurns >= expiry;
  });
}

export async function getPromptsOutsidePersonalHistory(
  prompts,
  playerId
) {
  validatePrompts(prompts);

  if (!playerId) {
    throw new Error("A player ID is required.");
  }

  const state = await getCooldownState();
  const history = new Set(
    state.personalPromptHistory[playerId] || []
  );

  return prompts.filter(prompt => !history.has(prompt.id));
}

export async function getAvailablePrompts(
  prompts,
  playerId
) {
  validatePrompts(prompts);

  const state = await getCooldownState();

  const personalHistory = new Set(
    state.personalPromptHistory[playerId] || []
  );

  const personalEligible = prompts.filter(
    prompt => !personalHistory.has(prompt.id)
  );

  return personalEligible.filter(prompt => {
    const cooldown = state.promptCooldowns[prompt.id];

    if (!cooldown) return true;

    return (
      !Number.isInteger(cooldown.expiresAtCompletedTurn) ||
      state.completedTurns >= cooldown.expiresAtCompletedTurn
    );
  });
}

export async function getPromptSelectionPool(
  prompts,
  playerId
) {
  validatePrompts(prompts);

  if (!playerId) {
    throw new Error("A player ID is required.");
  }

  const state = await getCooldownState();

  const personalHistory = new Set(
    state.personalPromptHistory[playerId] || []
  );

  const personalEligible = prompts.filter(
    prompt => !personalHistory.has(prompt.id)
  );

  if (personalEligible.length === 0) {
    return {
      prompts: [],
      personalHistoryResetRequired: prompts.length > 0,
      usingCooldownFallback: false
    };
  }

  const globallyAvailable = personalEligible.filter(prompt => {
    const cooldown = state.promptCooldowns[prompt.id];

    if (!cooldown) return true;

    return (
      !Number.isInteger(cooldown.expiresAtCompletedTurn) ||
      state.completedTurns >= cooldown.expiresAtCompletedTurn
    );
  });

  if (globallyAvailable.length > 0) {
    return {
      prompts: globallyAvailable,
      personalHistoryResetRequired: false,
      usingCooldownFallback: false
    };
  }

  const oldestExpiry = Math.min(
    ...personalEligible.map(prompt => {
      const cooldown = state.promptCooldowns[prompt.id];

      return Number.isInteger(cooldown?.expiresAtCompletedTurn)
        ? cooldown.expiresAtCompletedTurn
        : state.completedTurns;
    })
  );

  const fallbackPrompts = personalEligible.filter(prompt => {
    const cooldown = state.promptCooldowns[prompt.id];

    const expiry = Number.isInteger(
      cooldown?.expiresAtCompletedTurn
    )
      ? cooldown.expiresAtCompletedTurn
      : state.completedTurns;

    return expiry === oldestExpiry;
  });

  return {
    prompts: fallbackPrompts,
    personalHistoryResetRequired: false,
    usingCooldownFallback: true
  };
}

export async function resetPersonalPromptHistory(playerId) {
  if (!playerId) {
    throw new Error("A player ID is required.");
  }

  const session = await requireActiveSession();

  const personalPromptHistory = {
    ...(session.personalPromptHistory || {}),
    [playerId]: []
  };

  const updatedSession = {
    ...session,
    personalPromptHistory,
    updatedAt: Date.now()
  };

  await saveActiveSession(updatedSession);

  return updatedSession;
}

export async function completeTurn(
  selectedPlayerId,
  result = "complete"
) {
  if (!selectedPlayerId) {
    throw new Error("A selected player is required.");
  }

  if (!["complete", "pass"].includes(result)) {
    throw new Error("Turn result must be complete or pass.");
  }

  const session = await requireActiveSession();
  const currentTurn = session.currentTurn;

  if (!currentTurn) {
    throw new Error("There is no active turn.");
  }

  if (currentTurn.playerId !== selectedPlayerId) {
    throw new Error("The selected player does not match this turn.");
  }

  if (!currentTurn.promptPresented) {
    throw new Error("The challenge has not been presented.");
  }

  if (currentTurn.completed) {
    throw new Error("This turn has already been completed.");
  }

  const completedTurns = getCompletedTurns(session) + 1;
  const timestamp = Date.now();

  const playerCooldowns = {
    ...(session.playerCooldowns || {}),
    [selectedPlayerId]: {
      lastSelectedTurn: completedTurns,
      availableAgainAt:
        completedTurns + PLAYER_COOLDOWN_TURNS
    }
  };

  const history = [
    ...(session.history || []),
    {
      turn: completedTurns,
      playerId: selectedPlayerId,
      promptId: currentTurn.promptId,
      result,
      completedAt: timestamp
    }
  ];

  const updatedSession = {
    ...session,
    completedTurns,
    playerCooldowns,
    history,
    currentTurn: {
      ...currentTurn,
      phase: "completed",
      completed: true,
      result,
      completedAt: timestamp
    },
    updatedAt: timestamp
  };

  await saveActiveSession(updatedSession);

  return updatedSession;
}

export async function getPlayerCooldownRemaining(playerId) {
  if (!playerId) {
    throw new Error("A player ID is required.");
  }

  const state = await getCooldownState();
  const cooldown = state.playerCooldowns[playerId];

  if (!cooldown) return 0;

  const lastSelectedTurn = typeof cooldown === "number"
    ? cooldown
    : cooldown.lastSelectedTurn;

  if (!Number.isInteger(lastSelectedTurn)) return 0;

  return Math.max(
    0,
    PLAYER_COOLDOWN_TURNS -
      (state.completedTurns - lastSelectedTurn)
  );
}

export function getCooldownRules() {
  return {
    playerCooldownTurns: PLAYER_COOLDOWN_TURNS,
    promptCooldownTurns: PROMPT_COOLDOWN_TURNS
  };
}
