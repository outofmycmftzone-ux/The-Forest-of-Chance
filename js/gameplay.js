
import {
  getActiveSession,
  saveActiveSession
} from "./session.js";

import {
  getEligibilityContext,
  getEligiblePromptsForPlayer,
  getEligibleAdditionalParticipants,
  getParticipantRequirements
} from "./eligibility.js";

import {
  selectRandomPlayer,
  selectRandomItem,
  selectRandomParticipants
} from "./selection.js";

import {
  getPromptDeck
} from "./prompts.js";

import {
  getPromptSelectionPool,
  getPromptsOutsidePersonalHistory,
  resetPersonalPromptHistory,
  recordChallengePresented,
  completeTurn
} from "./cooldowns.js";

function validateChallengeType(type) {
  if (!["truth", "dare"].includes(type)) {
    throw new Error("Choose either Truth or Dare.");
  }
}

function getCompletedTurns(session) {
  return Number.isInteger(session.completedTurns)
    ? session.completedTurns
    : (session.history || []).length;
}

async function getEligibleDecks(player, context) {
  const [truths, dares] = await Promise.all([
    getPromptDeck("truth"),
    getPromptDeck("dare")
  ]);

  return {
    truth: getEligiblePromptsForPlayer(
      truths,
      player,
      context
    ),
    dare: getEligiblePromptsForPlayer(
      dares,
      player,
      context
    )
  };
}

export async function beginNextTurn() {
  const session = await getActiveSession();

  if (!session) {
    throw new Error("There is no active game.");
  }

  if (session.currentTurn && !session.currentTurn.completed) {
    throw new Error("The current turn must be finished first.");
  }

  const context = await getEligibilityContext();

  if (context.players.length === 0) {
    throw new Error("There are no present players.");
  }

  const eligiblePlayers = [];

  for (const player of context.players) {
    const decks = await getEligibleDecks(player, context);

    if (decks.truth.length || decks.dare.length) {
      eligiblePlayers.push(player);
    }
  }

  if (eligiblePlayers.length === 0) {
    throw new Error("No players currently have eligible prompts.");
  }

  const completedTurns = getCompletedTurns(session);

  const selectedPlayer = selectRandomPlayer(
    eligiblePlayers,
    session.playerCooldowns || {},
    completedTurns
  );

  if (!selectedPlayer) {
    throw new Error("A player could not be selected.");
  }

  const updatedSession = {
    ...session,
    currentTurn: {
      turnNumber: completedTurns + 1,
      playerId: selectedPlayer.id,
      phase: "player-selected",
      type: null,
      promptId: null,
      promptPresented: false,
      visiblePlayerIds: [],
      participantIds: [],
      completed: false,
      result: null
    },
    updatedAt: Date.now()
  };

  await saveActiveSession(updatedSession);

  return {
    player: selectedPlayer,
    turn: updatedSession.currentTurn
  };
}

export async function chooseChallengeType(type) {
  validateChallengeType(type);

  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  if (session.currentTurn.phase !== "player-selected") {
    throw new Error("The challenge type cannot be changed now.");
  }

  const context = await getEligibilityContext();
  const player = context.playerById.get(
    session.currentTurn.playerId
  );

  if (!player) {
    throw new Error("The selected player is no longer available.");
  }

  const decks = await getEligibleDecks(player, context);
  const selectedDeck = decks[type];
  const allEligiblePrompts = [
    ...decks.truth,
    ...decks.dare
  ];

  if (selectedDeck.length === 0) {
    throw new Error(
      `There are no eligible ${type} prompts for this player.`
    );
  }

  const unseenPrompts =
    await getPromptsOutsidePersonalHistory(
      allEligiblePrompts,
      player.id
    );

  if (unseenPrompts.length === 0) {
    await resetPersonalPromptHistory(player.id);
  }

  const pool = await getPromptSelectionPool(
    selectedDeck,
    player.id
  );

  if (pool.personalHistoryResetRequired) {
    throw new Error(
      `No unused ${type} prompts remain. Choose the other challenge type.`
    );
  }

  const prompt = selectRandomItem(pool.prompts);

  if (!prompt) {
    throw new Error("No suitable prompt could be selected.");
  }

  const updatedSession = {
    ...session,
    currentTurn: {
      ...session.currentTurn,
      type,
      promptId: prompt.id,
      phase: "prompt-selected",
      promptPresented: false
    },
    updatedAt: Date.now()
  };

  await saveActiveSession(updatedSession);

  return {
    type,
    prompt,
    turn: updatedSession.currentTurn,
    usingCooldownFallback: pool.usingCooldownFallback
  };
}

export async function getParticipantOptions(prompt) {
  if (!prompt?.id) {
    throw new Error("A valid prompt is required.");
  }

  const session = await getActiveSession();

  if (!session?.currentTurn ||
      session.currentTurn.promptId !== prompt.id) {
    throw new Error("This is not the current prompt.");
  }

  const context = await getEligibilityContext();
  const player = context.playerById.get(
    session.currentTurn.playerId
  );

  if (!player) {
    throw new Error("The selected player is unavailable.");
  }

  const requirements = getParticipantRequirements(prompt);
  const additional = requirements.additionalParticipants || {};

  const candidates = getEligibleAdditionalParticipants(
    prompt,
    player,
    context
  );

  const minimum = requirements.partnerRequired
    ? Math.max(1, additional.minimum || 0)
    : (additional.minimum || 0);

  const maximum = additional.maximum ?? candidates.length;

  if (candidates.length < minimum) {
    return {
      eligible: false,
      candidates: [],
      minimum,
      maximum,
      selection: additional.selection || "none"
    };
  }

  if (minimum === 0 && maximum === 0) {
    return {
      eligible: true,
      candidates: [],
      selectedParticipants: [],
      minimum,
      maximum,
      selection: "none"
    };
  }

  if (additional.selection === "random") {
    const selectedParticipants = selectRandomParticipants(
      candidates,
      minimum,
      maximum
    );

    return {
      eligible: true,
      candidates,
      selectedParticipants,
      minimum,
      maximum,
      selection: "random"
    };
  }

  return {
    eligible: true,
    candidates,
    selectedParticipants: null,
    minimum,
    maximum,
    selection: additional.selection || "manual"
  };
}

export async function confirmParticipants(participantIds = []) {
  const session = await getActiveSession();

  if (!session?.currentTurn ||
      session.currentTurn.phase !== "prompt-selected") {
    throw new Error("There is no prompt awaiting participants.");
  }

  const context = await getEligibilityContext();
  const player = context.playerById.get(
    session.currentTurn.playerId
  );

  if (!player) {
    throw new Error("The selected player is unavailable.");
  }

  const promptDeck = await getPromptDeck(
    session.currentTurn.type
  );

  const prompt = promptDeck.find(
    item => item.id === session.currentTurn.promptId
  );

  if (!prompt) {
    throw new Error("The selected prompt could not be loaded.");
  }

  const options = await getParticipantOptions(prompt);

  if (!options.eligible) {
    throw new Error("There are not enough eligible participants.");
  }

  let selectedIds = participantIds;

  if (options.selection === "random") {
    selectedIds = options.selectedParticipants.map(
      participant => participant.id
    );
  }

  const uniqueIds = [...new Set(selectedIds)];

  if (uniqueIds.length !== selectedIds.length) {
    throw new Error("A participant cannot be selected twice.");
  }

  if (
    uniqueIds.length < options.minimum ||
    uniqueIds.length > options.maximum
  ) {
    throw new Error("The participant count is outside the allowed limits.");
  }

  const eligibleIds = new Set(
    options.candidates.map(participant => participant.id)
  );

  if (uniqueIds.some(id => !eligibleIds.has(id))) {
    throw new Error("An ineligible participant was selected.");
  }

  const updatedSession = {
    ...session,
    currentTurn: {
      ...session.currentTurn,
      participantIds: uniqueIds,
      phase: "ready-to-present"
    },
    updatedAt: Date.now()
  };

  await saveActiveSession(updatedSession);

  return {
    participantIds: uniqueIds,
    turn: updatedSession.currentTurn
  };
}

export async function presentChallenge(
  prompt,
  visiblePlayerIds = []
) {
  if (!prompt?.id) {
    throw new Error("A valid prompt is required.");
  }

  const session = await getActiveSession();

  if (!session?.currentTurn ||
      session.currentTurn.promptId !== prompt.id) {
    throw new Error("This is not the current challenge.");
  }

  if (
    !["prompt-selected", "ready-to-present"].includes(
      session.currentTurn.phase
    )
  ) {
    throw new Error("The challenge cannot be presented now.");
  }

  const requiredViewers = [
    session.currentTurn.playerId,
    ...(session.currentTurn.participantIds || [])
  ];

  const viewers = [
    ...new Set([
      ...requiredViewers,
      ...visiblePlayerIds
    ])
  ];

  const updated = await recordChallengePresented(
    prompt,
    viewers
  );

  return updated.currentTurn;
}

export async function finishCurrentTurn(result = "complete") {
  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  return completeTurn(
    session.currentTurn.playerId,
    result
  );
}

export async function getCurrentTurn() {
  const session = await getActiveSession();

  if (!session) return null;

  return session.currentTurn || null;
}

export async function getTurnStatus() {
  const session = await getActiveSession();

  if (!session) {
    return {
      active: false,
      turn: null
    };
  }

  return {
    active: true,
    completedTurns: getCompletedTurns(session),
    turn: session.currentTurn || null
  };
}
