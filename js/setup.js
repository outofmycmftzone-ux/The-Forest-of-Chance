
import {
  getRecord,
  saveRecord,
  getAllRecords,
  deleteRecord
} from "./database.js";

import { getActiveSession } from "./session.js";

const SETTINGS_ID = "game-setup";

const DEFAULT_SETUP = {
  id: SETTINGS_ID,
  packs: {
    classic: true,
    unfiltered: true,
    intimate: true,
    wildcard: true
  },
  boundaries: {
    publicAffection: false,
    coupleChallenges: false,
    privateChallenges: false,
    groupChallenges: false
  }
};

const VALID_BOUNDARIES = Object.keys(DEFAULT_SETUP.boundaries);
const VALID_PACKS = Object.keys(DEFAULT_SETUP.packs);
const VALID_TYPES = ["truth", "dare"];
const VALID_SELECTIONS = ["none", "manual", "random"];
const VALID_PRIVACY = ["group", "private"];

function createId() {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error("Secure ID generation is unavailable.");
  }

  return `custom_${crypto.randomUUID()}`;
}

function clone(value) {
  return structuredClone(value);
}

function normalizeSetup(saved = {}) {
  return {
    ...clone(DEFAULT_SETUP),
    ...saved,
    id: SETTINGS_ID,
    packs: {
      ...DEFAULT_SETUP.packs,
      ...(saved.packs || {})
    },
    boundaries: {
      ...DEFAULT_SETUP.boundaries,
      ...(saved.boundaries || {})
    }
  };
}

async function ensureSetup() {
  const saved = await getRecord("settings", SETTINGS_ID);

  if (!saved) {
    const initial = clone(DEFAULT_SETUP);
    await saveRecord("settings", initial);
    return initial;
  }

  const normalized = normalizeSetup(saved);

  if (
    JSON.stringify(normalized) !== JSON.stringify(saved)
  ) {
    await saveRecord("settings", normalized);
  }

  return normalized;
}

function validateSetupChanges(changes) {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    throw new Error("Valid setup changes are required.");
  }

  if (changes.packs !== undefined) {
    if (!changes.packs || typeof changes.packs !== "object") {
      throw new Error("Pack settings must be an object.");
    }

    for (const [packId, enabled] of Object.entries(changes.packs)) {
      if (!VALID_PACKS.includes(packId)) {
        throw new Error(`Unknown content pack: ${packId}`);
      }

      if (typeof enabled !== "boolean") {
        throw new Error("Pack settings must be true or false.");
      }
    }
  }

  if (changes.boundaries !== undefined) {
    if (
      !changes.boundaries ||
      typeof changes.boundaries !== "object"
    ) {
      throw new Error("Boundary settings must be an object.");
    }

    for (const [boundaryId, enabled] of Object.entries(
      changes.boundaries
    )) {
      if (!VALID_BOUNDARIES.includes(boundaryId)) {
        throw new Error(`Unknown challenge boundary: ${boundaryId}`);
      }

      if (typeof enabled !== "boolean") {
        throw new Error("Boundary settings must be true or false.");
      }
    }
  }
}

export async function getSetup() {
  return ensureSetup();
}

export async function saveSetup(changes = {}) {
  validateSetupChanges(changes);

  const current = await ensureSetup();

  const updated = {
    ...current,
    ...changes,
    id: SETTINGS_ID,
    packs: {
      ...current.packs,
      ...(changes.packs || {})
    },
    boundaries: {
      ...current.boundaries,
      ...(changes.boundaries || {})
    },
    updatedAt: Date.now()
  };

  await saveRecord("settings", updated);

  return updated;
}

export async function setPackEnabled(packId, enabled) {
  if (!VALID_PACKS.includes(packId)) {
    throw new Error("Unknown content pack.");
  }

  if (typeof enabled !== "boolean") {
    throw new Error("Pack setting must be true or false.");
  }

  return saveSetup({
    packs: {
      [packId]: enabled
    }
  });
}

export async function setBoundary(boundaryId, enabled) {
  if (!VALID_BOUNDARIES.includes(boundaryId)) {
    throw new Error("Unknown challenge boundary.");
  }

  if (typeof enabled !== "boolean") {
    throw new Error("Boundary setting must be true or false.");
  }

  return saveSetup({
    boundaries: {
      [boundaryId]: enabled
    }
  });
}

export async function getCustomPrompts() {
  const prompts = await getAllRecords("customPrompts");

  return prompts.sort(
    (a, b) => (a.createdAt || 0) - (b.createdAt || 0)
  );
}

function validateCustomPrompt(type, text) {
  if (!VALID_TYPES.includes(type)) {
    throw new Error("Prompt type must be truth or dare.");
  }

  const normalizedText = String(text ?? "").trim();

  if (!normalizedText) {
    throw new Error("A prompt cannot be empty.");
  }

  if (normalizedText.length > 1500) {
    throw new Error("Prompts cannot exceed 1500 characters.");
  }

  return normalizedText;
}

function normalizeRequirements(requirements = {}) {
  if (
    !requirements ||
    typeof requirements !== "object" ||
    Array.isArray(requirements)
  ) {
    throw new Error("Prompt requirements must be an object.");
  }

  const boundaries = requirements.boundaries ?? [];

  if (!Array.isArray(boundaries)) {
    throw new Error("Prompt boundaries must be an array.");
  }

  const uniqueBoundaries = [...new Set(boundaries)];

  for (const boundary of uniqueBoundaries) {
    if (!VALID_BOUNDARIES.includes(boundary)) {
      throw new Error(`Unknown prompt boundary: ${boundary}`);
    }
  }

  const additional = requirements.additionalParticipants || {};

  if (
    !additional ||
    typeof additional !== "object" ||
    Array.isArray(additional)
  ) {
    throw new Error("Additional participant requirements must be an object.");
  }

  const minimum = additional.minimum ?? 0;
  const maximum = additional.maximum ?? 0;
  const selection = additional.selection ?? "none";

  if (
    !Number.isSafeInteger(minimum) ||
    !Number.isSafeInteger(maximum) ||
    minimum < 0 ||
    maximum < minimum ||
    maximum > 20
  ) {
    throw new Error("Invalid participant requirements.");
  }

  if (!VALID_SELECTIONS.includes(selection)) {
    throw new Error("Invalid participant selection method.");
  }

  if (maximum === 0 && selection !== "none") {
    throw new Error(
      "Prompts without additional participants must use no selection."
    );
  }

  if (maximum > 0 && selection === "none") {
    throw new Error(
      "Prompts with additional participants need a selection method."
    );
  }

  const privacy = requirements.privacy ?? "group";

  if (!VALID_PRIVACY.includes(privacy)) {
    throw new Error("Invalid prompt privacy setting.");
  }

  return {
    partnerRequired: Boolean(requirements.partnerRequired),
    boundaries: uniqueBoundaries,
    additionalParticipants: {
      minimum,
      maximum,
      selection,
      allowAssignedPartners: Boolean(additional.allowAssignedPartners)
    },
    privacy
  };
}

async function ensurePromptEditingAllowed() {
  const activeSession = await getActiveSession();

  if (activeSession) {
    throw new Error(
      "Custom prompts cannot be changed during an active game."
    );
  }
}

export async function addCustomPrompt(
  type,
  text,
  requirements = {}
) {
  await ensurePromptEditingAllowed();

  const normalizedText = validateCustomPrompt(type, text);
  const normalizedRequirements = normalizeRequirements(requirements);
  const timestamp = Date.now();

  const prompt = {
    id: createId(),
    type,
    text: normalizedText,
    packId: null,
    isCustom: true,
    requirements: normalizedRequirements,
    createdAt: timestamp,
    updatedAt: timestamp
  };

  await saveRecord("customPrompts", prompt);

  return prompt;
}

export async function updateCustomPrompt(promptId, changes = {}) {
  await ensurePromptEditingAllowed();

  if (!promptId) {
    throw new Error("A custom prompt ID is required.");
  }

  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    throw new Error("Valid prompt changes are required.");
  }

  const existing = await getRecord("customPrompts", promptId);

  if (!existing) {
    throw new Error("Custom prompt could not be found.");
  }

  const type = changes.type ?? existing.type;
  const text = changes.text ?? existing.text;
  const requirements = changes.requirements
    ? normalizeRequirements({
        ...existing.requirements,
        ...changes.requirements,
        additionalParticipants: {
          ...existing.requirements.additionalParticipants,
          ...(changes.requirements.additionalParticipants || {})
        }
      })
    : normalizeRequirements(existing.requirements);

  const updated = {
    ...existing,
    type,
    text: validateCustomPrompt(type, text),
    requirements,
    updatedAt: Date.now()
  };

  await saveRecord("customPrompts", updated);

  return updated;
}

export async function removeCustomPrompt(promptId) {
  await ensurePromptEditingAllowed();

  if (!promptId) {
    throw new Error("A custom prompt ID is required.");
  }

  const existing = await getRecord("customPrompts", promptId);

  if (!existing) {
    return false;
  }

  await deleteRecord("customPrompts", promptId);

  return true;
}

export async function getSetupOverview() {
  const [setup, prompts] = await Promise.all([
    getSetup(),
    getCustomPrompts()
  ]);

  return {
    setup,
    customTruths: prompts.filter(prompt => prompt.type === "truth"),
    customDares: prompts.filter(prompt => prompt.type === "dare"),
    totalCustomPrompts: prompts.length
  };
}
