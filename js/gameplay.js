
import {
  getActiveSession,
  saveActiveSession
} from "./session.js";

import {
  getEligibilityContext,
  getEligiblePromptsForPlayer,
  getEligibleAdditionalParticipants,
  getEligiblePlayersForPrompt,
  getParticipantRequirements,
  getEligiblePartners
} from "./eligibility.js";

import {
  selectRandomPlayer,
  selectRandomItem,
  selectRandomParticipants,
  selectWeightedItem
} from "./selection.js";

import { getPromptDeck } from "./prompts.js";

import {
  getPromptSelectionPool,
  getPromptsOutsidePersonalHistory,
  recordChallengePresented,
  completeTurn
} from "./cooldowns.js";

function normalizeType(type) {
  if (!["truth", "dare"].includes(type)) {
    throw new Error("Choose either Truth or Dare.");
  }
  return type;
}

function getTurnParticipants(turn) {
  return Array.isArray(turn?.participantIds)
    ? [...new Set(turn.participantIds)]
    : [];
}

function calculatePromptWeights(prompts) {
  const officialCounts = new Map();

  for (const prompt of prompts) {
    if (!prompt.isCustom && prompt.packId) {
      officialCounts.set(
        prompt.packId,
        (officialCounts.get(prompt.packId) || 0) + 1
      );
    }
  }

  return prompts.map(prompt => ({
    ...prompt,
    selectionWeight: prompt.isCustom
      ? 1
      : 1 / (officialCounts.get(prompt.packId) || 1)
  }));
}

async function getEligibleDecks(playerId, context) {
  const [truths, dares] = await Promise.all([
    getEligiblePromptsForPlayer(playerId, "truth", context),
    getEligiblePromptsForPlayer(playerId, "dare", context)
  ]);

  return {
    truth: truths,
    dare: dares,
    combined: [...truths, ...dares]
  };
}

async function getPlayerForTurn(turn, context) {
  if (!turn?.playerId) {
    throw new Error("The current turn has no selected player.");
  }

  const player = context.playersById.get(turn.playerId);

  if (!player) {
    throw new Error("The selected player is no longer present.");
  }

  return player;
}

async function getPromptForTurn(turn) {
  if (!turn?.promptId || !turn?.type) {
    throw new Error("The current turn has no selected prompt.");
  }

  const deck = await getPromptDeck(turn.type);
  const prompt = deck.find(item => item.id === turn.promptId);

  if (!prompt) {
    throw new Error("The selected prompt could not be found.");
  }

  return prompt;
}

function addPersonalPromptHistory(session, playerId, promptId) {
  session.personalPromptHistory ||= {};

  const history = session.personalPromptHistory[playerId] || [];

  if (!history.includes(promptId)) {
    session.personalPromptHistory[playerId] = [
      ...history,
      promptId
    ];
  }
}

function addDeclinedParticipant(turn, playerId) {
  turn.declinedParticipantIds ||= [];

  if (!turn.declinedParticipantIds.includes(playerId)) {
    turn.declinedParticipantIds.push(playerId);
  }

  turn.participantIds = getTurnParticipants(turn)
    .filter(id => id !== playerId);
}

export async function beginNextTurn() {
  const session = await getActiveSession();

  if (!session) {
    throw new Error("There is no active game.");
  }

  if (session.currentTurn && !session.currentTurn.completed) {
    throw new Error("The current turn must be completed first.");
  }

  const context = await getEligibilityContext();

  if (context.presentPlayers.length === 0) {
    throw new Error("There are no present players.");
  }

  const eligiblePlayers = [];

  for (const player of context.presentPlayers) {
    const decks = await getEligibleDecks(player.id, context);

    if (decks.combined.length > 0) {
      eligiblePlayers.push(player);
    }
  }

  if (eligiblePlayers.length === 0) {
    throw new Error("No present players have eligible prompts.");
  }

  const player = selectRandomPlayer(
    eligiblePlayers,
    session.playerCooldowns || {},
    session.completedTurns || 0
  );

  const turnNumber = (session.completedTurns || 0) + 1;

  session.currentTurn = {
    id: `turn_${turnNumber}_${Date.now()}`,
    turnNumber,
    playerId: player.id,
    phase: "player-selected",
    type: null,
    promptId: null,
    promptPresented: false,
    visiblePlayerIds: [],
    participantIds: [],
    declinedParticipantIds: [],
    replacementAttempts: 0,
    replacementPendingId: null,
    replacementExposed: false,
    completed: false,
    result: null,
    createdAt: Date.now()
  };

  await saveActiveSession(session);

  return {
    player,
    turn: session.currentTurn
  };
}

export async function chooseChallengeType(type) {
  normalizeType(type);

  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  const turn = session.currentTurn;

  if (turn.phase !== "player-selected") {
    throw new Error("The challenge type has already been chosen.");
  }

  const context = await getEligibilityContext();
  const player = await getPlayerForTurn(turn, context);
  const decks = await getEligibleDecks(player.id, context);

  if (decks.combined.length === 0) {
    throw new Error("There are no eligible prompts for this player.");
  }

  const unseenCombined = await getPromptsOutsidePersonalHistory(
    decks.combined,
    player.id
  );

  if (unseenCombined.length === 0) {
    session.personalPromptHistory ||= {};
    session.personalPromptHistory[player.id] = [];
  }

  const selectedDeck = decks[type];

  if (selectedDeck.length === 0) {
    throw new Error(
      `There are no eligible ${type} prompts. Choose the other challenge type.`
    );
  }

  const pool = await getPromptSelectionPool(
    selectedDeck,
    player.id
  );

  if (pool.length === 0) {
    throw new Error(
      `No unused ${type} prompts remain. Choose the other challenge type.`
    );
  }

  const prompt = selectWeightedItem(calculatePromptWeights(pool));

  turn.type = type;
  turn.promptId = prompt.id;
  turn.phase = "prompt-selected";
  turn.participantIds = [];
  turn.visiblePlayerIds = [];
  turn.declinedParticipantIds = [];
  turn.replacementAttempts = 0;
  turn.replacementPendingId = null;
  turn.replacementExposed = false;
  turn.promptPresented = false;
  turn.selectedAt = Date.now();

  await saveActiveSession(session);

  return {
    player,
    prompt,
    turn
  };
}

export async function getParticipantOptions(prompt) {
  if (!prompt?.id) {
    throw new Error("A valid prompt is required.");
  }

  const context = await getEligibilityContext();
  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  const player = await getPlayerForTurn(
    session.currentTurn,
    context
  );

  const requirements = getParticipantRequirements(prompt);

  const partners = requirements.partnerRequired
    ? getEligiblePartners(player, context)
    : [];

  if (requirements.partnerRequired && partners.length === 0) {
    throw new Error("This challenge requires the selected player's partner.");
  }

  const candidates = getEligibleAdditionalParticipants(
    player,
    prompt,
    context
  );

  if (candidates.length < requirements.minimum) {
    throw new Error("There are not enough eligible additional participants.");
  }

  return {
    player,
    partner: partners[0] || null,
    candidates,
    minimum: requirements.minimum,
    maximum: requirements.maximum,
    selection: requirements.selection,
    partnerRequired: requirements.partnerRequired
  };
}

export async function confirmParticipants(participantIds = []) {
  if (!Array.isArray(participantIds)) {
    throw new Error("Participant selections must be a list.");
  }

  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  const turn = session.currentTurn;

  if (turn.phase !== "prompt-selected") {
    throw new Error("Participants cannot be selected at this stage.");
  }

  const prompt = await getPromptForTurn(turn);
  const options = await getParticipantOptions(prompt);
  const uniqueIds = [...new Set(participantIds)];

  if (uniqueIds.length !== participantIds.length) {
    throw new Error("A participant cannot be selected more than once.");
  }

  if (uniqueIds.includes(options.player.id)) {
    throw new Error("The selected player cannot be an additional participant.");
  }

  if (options.partner && uniqueIds.includes(options.partner.id)) {
    throw new Error("The assigned partner is already included automatically.");
  }

  const candidateIds = new Set(
    options.candidates.map(candidate => candidate.id)
  );

  if (uniqueIds.some(id => !candidateIds.has(id))) {
    throw new Error("One or more selected participants are not eligible.");
  }

  if (
    uniqueIds.length < options.minimum ||
    uniqueIds.length > options.maximum
  ) {
    throw new Error(
      `Select between ${options.minimum} and ${options.maximum} additional participants.`
    );
  }

  let selectedAdditional;

  if (options.selection === "random") {
    if (uniqueIds.length > 0) {
      throw new Error(
        "Random participant selection must not include manual choices."
      );
    }

    selectedAdditional = selectRandomParticipants(
      options.candidates,
      options.minimum,
      options.maximum
    );
  } else {
    selectedAdditional = uniqueIds.map(id =>
      options.candidates.find(candidate => candidate.id === id)
    );
  }

  const allParticipants = [
    ...(options.partner ? [options.partner] : []),
    ...selectedAdditional
  ];

  turn.participantIds = [
    ...new Set(allParticipants.map(player => player.id))
  ];

  turn.phase = "ready-to-present";
  turn.participantsConfirmedAt = Date.now();

  await saveActiveSession(session);

  return {
    participants: allParticipants,
    turn
  };
}

export async function presentChallenge(prompt, visiblePlayerIds = []) {
  if (!prompt?.id) {
    throw new Error("A valid challenge is required.");
  }

  if (!Array.isArray(visiblePlayerIds)) {
    throw new Error("Visible player IDs must be a list.");
  }

  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  const turn = session.currentTurn;

  if (
    !["prompt-selected", "ready-to-present"].includes(turn.phase)
  ) {
    throw new Error("The challenge cannot be presented at this stage.");
  }

  if (turn.promptId !== prompt.id) {
    throw new Error("The challenge does not match the selected prompt.");
  }

  const requirements = getParticipantRequirements(prompt);

  if (
    requirements.partnerRequired ||
    requirements.minimum > 0 ||
    requirements.maximum > 0
  ) {
    if (turn.phase !== "ready-to-present") {
      throw new Error("Participants must be confirmed first.");
    }
  }

  const context = await getEligibilityContext();
  const player = await getPlayerForTurn(turn, context);
  const participantIds = getTurnParticipants(turn);

  const requiredVisibleIds = [
    player.id,
    ...participantIds
  ];

  const allVisibleIds = [
    ...new Set([
      ...requiredVisibleIds,
      ...visiblePlayerIds
    ])
  ];

  const eligiblePlayers = new Map(
    context.presentPlayers.map(person => [person.id, person])
  );

  if (allVisibleIds.some(id => !eligiblePlayers.has(id))) {
    throw new Error(
      "A player who is no longer present cannot see this challenge."
    );
  }

  const result = await recordChallengePresented(
    prompt,
    allVisibleIds
  );

  return {
    prompt,
    player,
    participants: participantIds.map(id => eligiblePlayers.get(id)),
    visiblePlayerIds: allVisibleIds,
    turn: result.currentTurn
  };
}

export async function declineParticipant(playerId) {
  if (!playerId) {
    throw new Error("A participant ID is required.");
  }

  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  const turn = session.currentTurn;

  if (!turn.promptPresented || turn.completed) {
    throw new Error("A participant can only decline a presented challenge.");
  }

  const prompt = await getPromptForTurn(turn);
  const context = await getEligibilityContext();
  const player = await getPlayerForTurn(turn, context);

  turn.declinedParticipantIds ||= [];
  turn.replacementAttempts ||= 0;

  if (turn.replacementPendingId) {
    if (turn.replacementPendingId !== playerId) {
      throw new Error("Only the selected replacement can respond.");
    }

    addDeclinedParticipant(turn, playerId);
    turn.replacementPendingId = null;
    turn.replacementExposed = false;

    await saveActiveSession(session);

    return {
      status: "player-may-pass",
      reason: "replacement-declined",
      turn
    };
  }

  if (!getTurnParticipants(turn).includes(playerId)) {
    throw new Error("This player is not an active challenge participant.");
  }

  addDeclinedParticipant(turn, playerId);

  const requirements = getParticipantRequirements(prompt);

  const isRequiredPartner =
    requirements.partnerRequired &&
    player.partnerId === playerId;

  if (isRequiredPartner) {
    await saveActiveSession(session);

    return {
      status: "player-may-pass",
      reason: "partner-declined",
      turn
    };
  }

  if (turn.replacementAttempts >= 1) {
    await saveActiveSession(session);

    return {
      status: "player-may-pass",
      reason: "replacement-already-used",
      turn
    };
  }

  const unavailableIds = new Set([
    player.id,
    ...getTurnParticipants(turn),
    ...turn.declinedParticipantIds
  ]);

  const candidates = getEligibleAdditionalParticipants(
    player,
    prompt,
    context
  ).filter(candidate => !unavailableIds.has(candidate.id));

  if (candidates.length === 0) {
    await saveActiveSession(session);

    return {
      status: "player-may-pass",
      reason: "no-eligible-replacement",
      turn
    };
  }

  const replacement = selectRandomItem(candidates);

  turn.participantIds.push(replacement.id);
  turn.replacementAttempts = 1;
  turn.replacementPendingId = replacement.id;
  turn.replacementExposed = false;
  turn.replacementSelectedAt = Date.now();

  await saveActiveSession(session);

  return {
    status: "replacement-selected",
    replacement,
    prompt,
    player,
    turn
  };
}

export async function presentReplacementChallenge(playerId) {
  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  const turn = session.currentTurn;

  if (
    !turn.promptPresented ||
    turn.replacementPendingId !== playerId
  ) {
    throw new Error("This player is not the pending replacement.");
  }

  if (turn.replacementExposed) {
    throw new Error("This replacement has already seen the challenge.");
  }

  const context = await getEligibilityContext();
  const replacement = context.playersById.get(playerId);

  if (!replacement) {
    throw new Error("The replacement player is no longer present.");
  }

  const prompt = await getPromptForTurn(turn);

  addPersonalPromptHistory(session, playerId, prompt.id);

  turn.visiblePlayerIds = [
    ...new Set([
      ...(turn.visiblePlayerIds || []),
      playerId
    ])
  ];

  turn.replacementExposed = true;
  turn.replacementExposedAt = Date.now();

  await saveActiveSession(session);

  return {
    replacement,
    prompt,
    turn
  };
}

export async function acceptReplacementParticipant(playerId) {
  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  const turn = session.currentTurn;

  if (
    turn.replacementPendingId !== playerId ||
    !turn.replacementExposed
  ) {
    throw new Error("This replacement has not been shown the challenge.");
  }

  const context = await getEligibilityContext();

  if (!context.playersById.has(playerId)) {
    throw new Error("The replacement player is no longer present.");
  }

  turn.replacementPendingId = null;
  turn.replacementExposed = false;
  turn.replacementAcceptedAt = Date.now();
  turn.phase = "presented";

  await saveActiveSession(session);

  return {
    player: context.playersById.get(playerId),
    turn
  };
}

export async function finishCurrentTurn(result = "complete") {
  if (!["complete", "pass"].includes(result)) {
    throw new Error("Choose complete or pass.");
  }

  const session = await getActiveSession();

  if (!session?.currentTurn) {
    throw new Error("There is no active turn.");
  }

  if (session.currentTurn.replacementPendingId) {
    throw new Error("The replacement must respond before the turn can end.");
  }

  return completeTurn(result);
}

export async function getCurrentTurn() {
  const session = await getActiveSession();

  if (!session?.currentTurn) {
    return null;
  }

  const context = await getEligibilityContext();
  const turn = session.currentTurn;

  const player = context.playersById.get(turn.playerId);

  const participants = getTurnParticipants(turn)
    .map(id => context.playersById.get(id))
    .filter(Boolean);

  let prompt = null;

  if (turn.promptId && turn.type) {
    try {
      prompt = await getPromptForTurn(turn);
    } catch {
      prompt = null;
    }
  }

  return {
    turn,
    player: player || null,
    participants,
    prompt,
    pendingReplacementId: turn.replacementPendingId || null
  };
}

export async function getTurnStatus() {
  const session = await getActiveSession();

  if (!session) {
    return {
      active: false,
      completedTurns: 0,
      currentTurn: null
    };
  }

  return {
    active: true,
    completedTurns: session.completedTurns || 0,
    currentTurn: session.currentTurn || null
  };
}

export async function getEligiblePlayerCountForPrompt(prompt) {
  const context = await getEligibilityContext();

  return getEligiblePlayersForPrompt(prompt, context).length;
}
