import {
  getActiveSession,
  saveActiveSession
} from "./session.js";

const PLAYER_COOLDOWN_TURNS = 3;
const PROMPT_COOLDOWN_TURNS = 15;

function normalizeIdList(ids) {
  if (!Array.isArray(ids)) return [];

  return [...new Set(
    ids.filter(id => typeof id === "string" && id.length > 0)
  )];
}

function getCompletedTurns(session) {
  return Number.isInteger(session.completedTurns)
    ? session.completedTurns
    : session.history.length;
}

function getPersonalHistory(session, playerId) {
  return normalizeIdList(
    session.personalPromptHistory?.[playerId]
  );
}

export async function getCooldownState() {
  const session = await getActiveSession();

  if (!session) {
    throw new Error("There is no active game.");
  }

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

  const session = await getActiveSession();

  if (!session) {
    throw new Error("There is no active game.");
  }

  const completedTurns = getCompletedTurns(session);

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

  const viewers = normalizeIdList(visiblePlayerIds);

  viewers.forEach(playerId => {
    personalPromptHistory[playerId] = normalizeIdList([
      ...(personalPromptHistory[playerId] || []),
      prompt.id
    ]);
  });

  const updated = {
    ...session,
    currentTurn: {
      ...(session.currentTurn || {}),
      promptId: prompt.id,
      promptPresented: true,
      visiblePlayerIds: viewers,
      presentedAt: Date.now()
    },
    promptCooldowns,
    personalPromptHistory,
    updatedAt: Date.now()
  };

  await saveActiveSession(updated);

  return updated;
}

export async function getPromptsOutsideGlobalCooldown(prompts) {
  if (!Array.isArray(prompts)) {
    throw new Error("Prompts must be an array.");
  }

  const state = await getCooldownState();

  return prompts.filter(prompt => {
    const cooldown = state.promptCooldowns[prompt.id];

    if (!cooldown) return true;

    return state.completedTurns >=
      cooldown.expiresAtCompletedTurn;
  });
}

export async function getPromptsOutsidePersonalHistory(
  prompts,
  playerId
) {
  if (!Array.isArray(prompts)) {
    throw new Error("Prompts must be an array.");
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
  const personalEligible =
    await getPromptsOutsidePersonalHistory(prompts, playerId);

  if (personalEligible.length === 0) {
    return [];
  }

  return getPromptsOutsideGlobalCooldown(personalEligible);
}

export async function getPromptSelectionPool(
  prompts,
  playerId
) {
  const personalEligible =
    await getPromptsOutsidePersonalHistory(prompts, playerId);

  if (personalEligible.length === 0) {
    return {
      prompts: [],
      personalHistoryResetRequired: true,
      usingCooldownFallback: false
    };
  }

  const globallyAvailable =
    await getPromptsOutsideGlobalCooldown(personalEligible);

  if (globallyAvailable.length > 0) {
    return {
      prompts: globallyAvailable,
      personalHistoryResetRequired: false,
      usingCooldownFallback: false
    };
  }

  const state = await getCooldownState();

  const oldestExpiry = Math.min(
    ...personalEligible.map(prompt => {
      const cooldown = state.promptCooldowns[prompt.id];

      return cooldown?.expiresAtCompletedTurn ??
        state.completedTurns;
    })
  );

  const fallbackPrompts = personalEligible.filter(prompt => {
    const cooldown = state.promptCooldowns[prompt.id];

    return (
      (cooldown?.expiresAtCompletedTurn ??
        state.completedTurns) === oldestExpiry
    );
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

  const session = await getActiveSession();

  if (!session) {
    throw new Error("There is no active game.");
  }

  const personalPromptHistory = {
    ...(session.personalPromptHistory || {})
  };

  personalPromptHistory[playerId] = [];

  await saveActiveSession({
    ...session,
    personalPromptHistory,
    updatedAt: Date.now()
  });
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

  const session = await getActiveSession();

  if (!session) {
    throw new Error("There is no active game.");
  }

  if (!session.currentTurn?.promptPresented) {
    throw new Error("The current challenge has not been presented.");
  }

  if (session.currentTurn.completed) {
    throw new Error("This turn has already been completed.");
  }

  const completedTurns = getCompletedTurns(session) + 1;

  const playerCooldowns = {
    ...(session.playerCooldowns || {}),
    [selectedPlayerId]: {
      lastSelectedTurn: completedTurns,
      availableAgainAt: completedTurns + PLAYER_COOLDOWN_TURNS
    }
  };

  const history = [
    ...(session.history || []),
    {
      turn: completedTurns,
      playerId: selectedPlayerId,
      promptId: session.currentTurn.promptId,
      result,
      completedAt: Date.now()
    }
  ];

  const updated = {
    ...session,
    completedTurns,
    playerCooldowns,
    history,
    currentTurn: {
      ...session.currentTurn,
      completed: true,
      result,
      completedAt: Date.now()
    },
    updatedAt: Date.now()
  };

  await saveActiveSession(updated);

  return updated;
}

export async function getPlayerCooldownRemaining(playerId) {
  const state = await getCooldownState();
  const cooldown = state.playerCooldowns[playerId];

  if (!cooldown) return 0;

  const lastSelectedTurn =
    typeof cooldown === "number"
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