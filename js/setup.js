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

function createId() {
  if (crypto.randomUUID) {
    return `custom_${crypto.randomUUID()}`;
  }

  return `custom_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function clone(value) {
  return structuredClone(value);
}

async function ensureSetup() {
  const saved = await getRecord("settings", SETTINGS_ID);

  if (saved) {
    return {
      ...clone(DEFAULT_SETUP),
      ...saved,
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

  const initial = clone(DEFAULT_SETUP);
  await saveRecord("settings", initial);

  return initial;
}

export async function getSetup() {
  return ensureSetup();
}

export async function saveSetup(changes) {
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
  const setup = await ensureSetup();

  if (!Object.hasOwn(setup.packs, packId)) {
    throw new Error("Unknown content pack.");
  }

  return saveSetup({
    packs: {
      [packId]: Boolean(enabled)
    }
  });
}

export async function setBoundary(boundaryId, enabled) {
  const setup = await ensureSetup();

  if (!Object.hasOwn(setup.boundaries, boundaryId)) {
    throw new Error("Unknown challenge boundary.");
  }

  return saveSetup({
    boundaries: {
      [boundaryId]: Boolean(enabled)
    }
  });
}

export async function getCustomPrompts() {
  const prompts = await getAllRecords("customPrompts");

  return prompts.sort((a, b) => a.createdAt - b.createdAt);
}

function validateCustomPrompt(type, text) {
  if (!["truth", "dare"].includes(type)) {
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

async function ensurePromptEditingAllowed() {
  const activeSession = await getActiveSession();

  if (activeSession) {
    throw new Error("Custom prompts cannot be changed during an active game.");
  }
}

export async function addCustomPrompt(type, text, requirements = {}) {
  await ensurePromptEditingAllowed();

  const prompt = {
    id: createId(),
    type,
    text: validateCustomPrompt(type, text),
    packId: null,
    isCustom: true,
    requirements: {
      partnerRequired: Boolean(requirements.partnerRequired),
      boundaries: Array.isArray(requirements.boundaries)
        ? [...new Set(requirements.boundaries)]
        : [],
      additionalParticipants: {
        minimum: Number(requirements.additionalParticipants?.minimum || 0),
        maximum: Number(requirements.additionalParticipants?.maximum || 0),
        selection: requirements.additionalParticipants?.selection || "none",
        allowAssignedPartners: Boolean(
          requirements.additionalParticipants?.allowAssignedPartners
        )
      },
      privacy: requirements.privacy || "group"
    },
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  if (
    prompt.requirements.additionalParticipants.minimum < 0 ||
    prompt.requirements.additionalParticipants.maximum <
      prompt.requirements.additionalParticipants.minimum
  ) {
    throw new Error("Invalid participant requirements.");
  }

  if (
    !["none", "manual", "random"].includes(
      prompt.requirements.additionalParticipants.selection
    )
  ) {
    throw new Error("Invalid participant selection method.");
  }

  if (!["group", "private"].includes(prompt.requirements.privacy)) {
    throw new Error("Invalid prompt privacy setting.");
  }

  await saveRecord("customPrompts", prompt);

  return prompt;
}

export async function updateCustomPrompt(promptId, changes) {
  await ensurePromptEditingAllowed();

  const existing = await getRecord("customPrompts", promptId);

  if (!existing) {
    throw new Error("Custom prompt could not be found.");
  }

  const updated = {
    ...existing,
    updatedAt: Date.now()
  };

  if (Object.hasOwn(changes, "type")) {
    updated.type = changes.type;
  }

  if (Object.hasOwn(changes, "text")) {
    updated.text = validateCustomPrompt(
      changes.type || existing.type,
      changes.text
    );
  }

  if (Object.hasOwn(changes, "requirements")) {
    updated.requirements = {
      ...existing.requirements,
      ...changes.requirements,
      boundaries: Array.isArray(changes.requirements.boundaries)
        ? [...new Set(changes.requirements.boundaries)]
        : existing.requirements.boundaries,
      additionalParticipants: {
        ...existing.requirements.additionalParticipants,
        ...(changes.requirements.additionalParticipants || {})
      }
    };
  }

  await saveRecord("customPrompts", updated);

  return updated;
}

export async function removeCustomPrompt(promptId) {
  await ensurePromptEditingAllowed();

  await deleteRecord("customPrompts", promptId);
}

export async function getSetupOverview() {
  const setup = await getSetup();
  const prompts = await getCustomPrompts();

  return {
    setup,
    customTruths: prompts.filter(prompt => prompt.type === "truth"),
    customDares: prompts.filter(prompt => prompt.type === "dare"),
    totalCustomPrompts: prompts.length
  };
}