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
    typeof player.name === "string"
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
    playerById: new Map(players.map(player => [player.id, player]))
  };
}

export function isPlayerAvailable(player, context) {
  if (!isValidPlayer(player)) return false;

  return context.players.some(
    presentPlayer => presentPlayer.id === player.id
  );
}

export function areBoundariesSatisfied(prompt, context) {
  const requirements = prompt?.requirements || {};
  const boundaries = requirements.boundaries || [];

  if (!Array.isArray(boundaries)) return false;

  return boundaries.every(boundary => {
    if (!VALID_BOUNDARIES.includes(boundary)) return false;

    return context.setup.boundaries[boundary] === true;
  });
}

export function isPartnerEligible(player, context) {
  if (!isValidPlayer(player) || !player.partnerId) return false;

  const partner = context.playerById.get(player.partnerId);

  if (!partner) return false;

  return partner.partnerId === player.id;
}

export function getEligiblePartners(player, context) {
  if (!isPartnerEligible(player, context)) return [];

  return [
    context.playerById.get(player.partnerId)
  ];
}

export function getEligibleAdditionalParticipants(
  prompt,
  selectedPlayer,
  context
) {
  const requirements = prompt?.requirements || {};
  const participantRules = requirements.additionalParticipants || {};

  const minimum = Number(participantRules.minimum ?? 0);
  const maximum = Number(participantRules.maximum ?? 0);

  if (minimum === 0 && maximum === 0) return [];

  let candidates = context.players.filter(
    player => player.id !== selectedPlayer.id
  );

  const selectedPartner = selectedPlayer.partnerId
    ? context.playerById.get(selectedPlayer.partnerId)
    : null;

  if (
    selectedPartner &&
    !participantRules.allowAssignedPartners
  ) {
    candidates = candidates.filter(
      player => player.id !== selectedPartner.id
    );
  }

  if (requirements.partnerRequired) {
    if (!isPartnerEligible(selectedPlayer, context)) return [];

    const partner = context.playerById.get(selectedPlayer.partnerId);

    candidates = candidates.filter(
      player => player.id === partner.id
    );
  }

  return candidates;
}

export function isPromptEligibleForPlayer(
  prompt,
  player,
  context
) {
  if (!prompt || !isValidPlayer(player)) return false;

  if (!isPlayerAvailable(player, context)) return false;

  const requirements = prompt.requirements || {};

  if (!areBoundariesSatisfied(prompt, context)) return false;

  if (
    requirements.partnerRequired &&
    !isPartnerEligible(player, context)
  ) {
    return false;
  }

  const participantRules =
    requirements.additionalParticipants || {};

  const minimum = Number(participantRules.minimum ?? 0);
  const maximum = Number(participantRules.maximum ?? 0);

  if (
    minimum > 0 ||
    maximum > 0
  ) {
    const candidates = getEligibleAdditionalParticipants(
      prompt,
      player,
      context
    );

    if (candidates.length < minimum) return false;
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
  return prompts.filter(prompt =>
    isPromptEligibleForPlayer(prompt, player, context)
  );
}

export function getParticipantRequirements(prompt) {
  const requirements = prompt?.requirements || {};

  return {
    partnerRequired: Boolean(requirements.partnerRequired),
    boundaries: [...(requirements.boundaries || [])],
    additionalParticipants: {
      minimum: Number(
        requirements.additionalParticipants?.minimum ?? 0
      ),
      maximum: Number(
        requirements.additionalParticipants?.maximum ?? 0
      ),
      selection:
        requirements.additionalParticipants?.selection || "none",
      allowAssignedPartners: Boolean(
        requirements.additionalParticipants?.allowAssignedPartners
      )
    },
    privacy: requirements.privacy || "group"
  };
}