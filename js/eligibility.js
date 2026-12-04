
import { getSetup } from "./setup.js";
import { getPresentPlayers } from "./players.js";

const VALID_BOUNDARIES = [
  "publicAffection",
  "coupleChallenges",
  "privateChallenges",
  "groupChallenges"
];

function isValidPlayer(player) {
  return Boolean(
    player &&
    typeof player.id === "string" &&
    player.id.length > 0
  );
}

function getRequirements(prompt) {
  return prompt?.requirements || {};
}

function getAdditionalRequirements(prompt) {
  const additional = getRequirements(prompt).additionalParticipants || {};

  return {
    minimum: Number.isInteger(additional.minimum)
      ? additional.minimum
      : 0,
    maximum: Number.isInteger(additional.maximum)
      ? additional.maximum
      : 0,
    selection: additional.selection || "none",
    allowAssignedPartners: additional.allowAssignedPartners === true
  };
}

function isIntimatePrompt(prompt) {
  return prompt?.packId === "intimate";
}

function requiresPrivateBoundary(prompt) {
  return getRequirements(prompt).privacy === "private";
}

function requiresGroupBoundary(prompt) {
  const additional = getAdditionalRequirements(prompt);

  return (
    !getRequirements(prompt).partnerRequired &&
    (additional.minimum > 0 || additional.maximum > 0)
  );
}

function requiresCoupleBoundary(prompt) {
  return (
    isIntimatePrompt(prompt) &&
    getRequirements(prompt).partnerRequired === true
  );
}

export async function getEligibilityContext() {
  const [setup, players] = await Promise.all([
    getSetup(),
    getPresentPlayers()
  ]);

  return {
    setup,
    players,
    playerById: new Map(
      players.map(player => [player.id, player])
    )
  };
}

export function isPlayerAvailable(player, context) {
  if (!isValidPlayer(player)) return false;

  return context.players.some(
    candidate => candidate.id === player.id
  );
}

export function areBoundariesSatisfied(prompt, context) {
  const requirements = getRequirements(prompt);
  const boundaries = Array.isArray(requirements.boundaries)
    ? requirements.boundaries
    : [];

  const enabledBoundaries = context.setup?.boundaries || {};

  if (boundaries.some(boundary =>
    !VALID_BOUNDARIES.includes(boundary)
  )) {
    return false;
  }

  if (boundaries.some(boundary =>
    enabledBoundaries[boundary] !== true
  )) {
    return false;
  }

  if (
    requiresPrivateBoundary(prompt) &&
    enabledBoundaries.privateChallenges !== true
  ) {
    return false;
  }

  if (
    requiresGroupBoundary(prompt) &&
    enabledBoundaries.groupChallenges !== true
  ) {
    return false;
  }

  if (
    requiresCoupleBoundary(prompt) &&
    enabledBoundaries.coupleChallenges !== true
  ) {
    return false;
  }

  if (
    isIntimatePrompt(prompt) &&
    requirements.partnerRequired === true &&
    enabledBoundaries.coupleChallenges !== true
  ) {
    return false;
  }

  return true;
}

export function isPartnerEligible(player, context) {
  if (!isValidPlayer(player) || !player.partnerId) {
    return false;
  }

  const partner = context.playerById.get(player.partnerId);

  if (!partner || partner.id === player.id) {
    return false;
  }

  return partner.partnerId === player.id;
}

export function getEligiblePartners(player, context) {
  if (!isPartnerEligible(player, context)) {
    return [];
  }

  return [
    context.playerById.get(player.partnerId)
  ];
}

export function getEligibleAdditionalParticipants(
  prompt,
  selectedPlayer,
  context
) {
  if (!isPlayerAvailable(selectedPlayer, context)) {
    return [];
  }

  const requirements = getRequirements(prompt);
  const additional = getAdditionalRequirements(prompt);

  const candidates = context.players.filter(player =>
    player.id !== selectedPlayer.id
  );

  if (requirements.partnerRequired === true) {
    const partners = getEligiblePartners(
      selectedPlayer,
      context
    );

    if (partners.length === 0) {
      return [];
    }

    return partners;
  }

  if (!additional.allowAssignedPartners) {
    return candidates.filter(player => {
      const partner = context.playerById.get(player.partnerId);

      return !partner || partner.id === selectedPlayer.id;
    });
  }

  return candidates;
}

export function isPromptEligibleForPlayer(
  prompt,
  player,
  context
) {
  if (!prompt?.id || !isValidPlayer(player)) {
    return false;
  }

  if (!isPlayerAvailable(player, context)) {
    return false;
  }

  if (!areBoundariesSatisfied(prompt, context)) {
    return false;
  }

  const requirements = getRequirements(prompt);
  const additional = getAdditionalRequirements(prompt);

  if (requirements.partnerRequired === true) {
    if (!isPartnerEligible(player, context)) {
      return false;
    }
  }

  const candidates = getEligibleAdditionalParticipants(
    prompt,
    player,
    context
  );

  if (candidates.length < additional.minimum) {
    return false;
  }

  if (
    requirements.partnerRequired === true &&
    candidates.length === 0
  ) {
    return false;
  }

  return true;
}

export function getEligiblePlayersForPrompt(
  prompt,
  context
) {
  return context.players.filter(player =>
    isPromptEligibleForPlayer(prompt, player, context)
  );
}

export function getEligiblePromptsForPlayer(
  prompts,
  player,
  context
) {
  if (!Array.isArray(prompts)) {
    return [];
  }

  return prompts.filter(prompt =>
    isPromptEligibleForPlayer(prompt, player, context)
  );
}

export function getParticipantRequirements(prompt) {
  const requirements = getRequirements(prompt);
  const additional = getAdditionalRequirements(prompt);

  return {
    partnerRequired: requirements.partnerRequired === true,
    boundaries: Array.isArray(requirements.boundaries)
      ? [...requirements.boundaries]
      : [],
    additionalParticipants: additional,
    privacy: requirements.privacy || "group"
  };
}
