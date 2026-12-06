import { getSetup } from "./setup.js";
import { getPresentPlayers } from "./players.js";
import { getPromptDeck } from "./prompts.js";

const VALID_BOUNDARIES = [
  "publicAffection",
  "coupleChallenges",
  "privateChallenges",
  "groupChallenges"
];

const VALID_CONSENT_CATEGORIES = new Set([
  "ordinary",
  "intimate",
  "flirty",
  "sexual"
]);

function getRequirements(prompt) {
  return prompt?.requirements || {};
}

function getAdditionalRequirements(prompt) {
  const additional = getRequirements(prompt).additionalParticipants || {};

  return {
    minimum: additional.minimum ?? 0,
    maximum: additional.maximum ?? 0,
    selection: additional.selection ?? "none",
    allowAssignedPartners: Boolean(additional.allowAssignedPartners)
  };
}

function getPromptConsentCategory(prompt) {
  if (typeof prompt?.consentCategory === "string") {
    return prompt.consentCategory;
  }

  // Existing intimate-pack prompts are treated as intimate until explicitly
  // categorized as flirty or sexual. Other existing prompts remain ordinary.
  return prompt?.packId === "intimate" ? "intimate" : "ordinary";
}

export function playerHasPromptConsent(player, prompt) {
  if (!player || !prompt) {
    return false;
  }

  const category = getPromptConsentCategory(prompt);

  if (!VALID_CONSENT_CATEGORIES.has(category)) {
    return false;
  }

  if (category === "ordinary") {
    return true;
  }

  return player.consent?.[category] === true;
}

function isIntimatePrompt(prompt) {
  return prompt?.packId === "intimate";
}

function requiresPrivateBoundary(prompt) {
  const requirements = getRequirements(prompt);

  return (
    requirements.privacy === "private" ||
    requirements.boundaries?.includes("privateChallenges") ||
    (isIntimatePrompt(prompt) && requirements.privacy !== "group")
  );
}

function requiresGroupBoundary(prompt) {
  const additional = getAdditionalRequirements(prompt);

  return (
    additional.minimum > 0 ||
    additional.maximum > 0 ||
    getRequirements(prompt).boundaries?.includes("groupChallenges")
  );
}

function requiresCoupleBoundary(prompt) {
  return (
    isIntimatePrompt(prompt) &&
    Boolean(getRequirements(prompt).partnerRequired)
  );
}

function normalizeContext(context) {
  if (context?.setup && Array.isArray(context.presentPlayers)) {
    return context;
  }

  return null;
}

export async function getEligibilityContext() {
  const [setup, presentPlayers] = await Promise.all([
    getSetup(),
    getPresentPlayers()
  ]);

  return {
    setup,
    presentPlayers,
    playersById: new Map(
      presentPlayers.map(player => [player.id, player])
    )
  };
}

export function isPlayerAvailable(player, context) {
  const normalized = normalizeContext(context);

  if (!player || !normalized) {
    return false;
  }

  return normalized.presentPlayers.some(
    present => present.id === player.id
  );
}

export function areBoundariesSatisfied(prompt, context) {
  const normalized = normalizeContext(context);

  if (!normalized || !prompt) {
    return false;
  }

  const enabled = normalized.setup.boundaries || {};
  const requirements = getRequirements(prompt);
  const requested = new Set(requirements.boundaries || []);

  for (const boundary of requested) {
    if (
      !VALID_BOUNDARIES.includes(boundary) ||
      enabled[boundary] !== true
    ) {
      return false;
    }
  }

  if (
    requiresPrivateBoundary(prompt) &&
    enabled.privateChallenges !== true
  ) {
    return false;
  }

  if (
    requiresGroupBoundary(prompt) &&
    enabled.groupChallenges !== true
  ) {
    return false;
  }

  if (
    requiresCoupleBoundary(prompt) &&
    enabled.coupleChallenges !== true
  ) {
    return false;
  }

  return true;
}

export function isPartnerEligible(player, context) {
  const normalized = normalizeContext(context);

  if (!player?.partnerId || !normalized) {
    return false;
  }

  const partner = normalized.playersById.get(player.partnerId);

  return Boolean(
    partner &&
    partner.id !== player.id &&
    partner.partnerId === player.id
  );
}

export function getEligiblePartners(player, context) {
  const normalized = normalizeContext(context);

  if (!normalized || !isPartnerEligible(player, normalized)) {
    return [];
  }

  const partner = normalized.playersById.get(player.partnerId);

  return partner ? [partner] : [];
}

export function getEligibleAdditionalParticipants(
  player,
  prompt,
  context
) {
  const normalized = normalizeContext(context);

  if (!normalized || !player || !prompt) {
    return [];
  }

  const requirements = getAdditionalRequirements(prompt);

  if (requirements.maximum === 0) {
    return [];
  }

  const activePartnerId = player.partnerId;

  return normalized.presentPlayers.filter(candidate => {
    if (candidate.id === player.id) {
      return false;
    }

    if (
      !requirements.allowAssignedPartners &&
      candidate.id === activePartnerId
    ) {
      return false;
    }

    return playerHasPromptConsent(candidate, prompt);
  });
}

export function isPromptEligibleForPlayer(
  prompt,
  player,
  context
) {
  const normalized = normalizeContext(context);

  if (!normalized || !prompt || !isPlayerAvailable(player, normalized)) {
    return false;
  }

  if (!playerHasPromptConsent(player, prompt)) {
    return false;
  }

  if (!areBoundariesSatisfied(prompt, normalized)) {
    return false;
  }

  const requirements = getRequirements(prompt);

  if (requirements.partnerRequired) {
    if (!isPartnerEligible(player, normalized)) {
      return false;
    }

    const partner = normalized.playersById.get(player.partnerId);

    if (!playerHasPromptConsent(partner, prompt)) {
      return false;
    }
  }

  const additional = getAdditionalRequirements(prompt);

  if (additional.maximum > 0) {
    const candidates = getEligibleAdditionalParticipants(
      player,
      prompt,
      normalized
    );

    if (candidates.length < additional.minimum) {
      return false;
    }
  }

  return true;
}

export function getEligiblePlayersForPrompt(
  prompt,
  context
) {
  const normalized = normalizeContext(context);

  if (!normalized || !prompt) {
    return [];
  }

  return normalized.presentPlayers.filter(player =>
    isPromptEligibleForPlayer(prompt, player, normalized)
  );
}

export async function getEligiblePromptsForPlayer(
  playerId,
  type,
  context
) {
  const normalized = normalizeContext(context) ||
    await getEligibilityContext();

  const player = normalized.playersById.get(playerId);

  if (!player) {
    return [];
  }

  const deck = Array.isArray(type)
    ? type
    : await getPromptDeck(type);

  return deck.filter(prompt =>
    isPromptEligibleForPlayer(prompt, player, normalized)
  );
}

export function getParticipantRequirements(prompt) {
  const requirements = getRequirements(prompt);
  const additional = getAdditionalRequirements(prompt);

  return {
    partnerRequired: Boolean(requirements.partnerRequired),
    minimum: additional.minimum,
    maximum: additional.maximum,
    selection: additional.selection,
    allowAssignedPartners: additional.allowAssignedPartners,
    privacy: requirements.privacy || "group",
    boundaries: [...(requirements.boundaries || [])]
  };
}
