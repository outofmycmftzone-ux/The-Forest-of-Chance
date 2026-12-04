
import { getAllRecords } from "./database.js";
import { getSetup } from "./setup.js";

const PACK_PATHS = {
  classic: "./data/packs/classic.json",
  unfiltered: "./data/packs/unfiltered.json",
  intimate: "./data/packs/intimate.json",
  wildcard: "./data/packs/wildcard.json"
};

const VALID_TYPES = ["truth", "dare"];
const VALID_PRIVACY = ["group", "private"];
const VALID_SELECTIONS = ["none", "manual", "random"];
const VALID_BOUNDARIES = [
  "publicAffection",
  "coupleChallenges",
  "privateChallenges",
  "groupChallenges"
];

const PLACEHOLDER_PROMPTS = {
  truth: [
    {
      id: "placeholder_truth_1",
      type: "truth",
      text: "What's a small thing that reliably makes your day better?",
      requirements: {}
    },
    {
      id: "placeholder_truth_2",
      type: "truth",
      text: "What's something you've always wanted to try but haven't yet?",
      requirements: {}
    },
    {
      id: "placeholder_truth_3",
      type: "truth",
      text: "What's a moment from your life that still makes you laugh?",
      requirements: {}
    }
  ],
  dare: [
    {
      id: "placeholder_dare_1",
      type: "dare",
      text: "Give another player a genuine compliment.",
      requirements: {}
    },
    {
      id: "placeholder_dare_2",
      type: "dare",
      text: "Invent a dramatic title for yourself and announce it to the group.",
      requirements: {}
    },
    {
      id: "placeholder_dare_3",
      type: "dare",
      text: "Describe your day as though you were narrating an epic adventure.",
      requirements: {}
    }
  ]
};

const packCache = new Map();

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
    throw new Error("Invalid additional participant requirements.");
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

function normalizePrompt(prompt, expectedType, expectedPackId) {
  if (!prompt || typeof prompt !== "object" || Array.isArray(prompt)) {
    throw new Error("Invalid prompt entry.");
  }

  if (
    typeof prompt.id !== "string" ||
    !prompt.id.trim()
  ) {
    throw new Error("Every prompt must have a unique ID.");
  }

  if (!VALID_TYPES.includes(prompt.type)) {
    throw new Error(`Prompt ${prompt.id} has an invalid type.`);
  }

  if (expectedType && prompt.type !== expectedType) {
    throw new Error(`Prompt ${prompt.id} is in the wrong deck.`);
  }

  if (
    typeof prompt.text !== "string" ||
    !prompt.text.trim() ||
    prompt.text.length > 1500
  ) {
    throw new Error(`Prompt ${prompt.id} has invalid text.`);
  }

  if (
    expectedPackId &&
    prompt.packId !== expectedPackId
  ) {
    throw new Error(`Prompt ${prompt.id} has an incorrect pack ID.`);
  }

  const requirements = normalizeRequirements(prompt.requirements);

  return {
    ...prompt,
    text: prompt.text.trim(),
    requirements
  };
}

export function validatePromptCollection(
  prompts,
  options = {}
) {
  if (!Array.isArray(prompts)) {
    throw new Error("Prompt collection must be an array.");
  }

  const seenIds = new Set();

  const normalized = prompts.map(prompt => {
    const result = normalizePrompt(
      prompt,
      options.type,
      options.packId
    );

    if (seenIds.has(result.id)) {
      throw new Error(`Duplicate prompt ID: ${result.id}`);
    }

    seenIds.add(result.id);

    return result;
  });

  return normalized;
}

async function loadPack(packId) {
  if (!PACK_PATHS[packId]) {
    throw new Error(`Unknown content pack: ${packId}`);
  }

  if (packCache.has(packId)) {
    return packCache.get(packId);
  }

  const loading = (async () => {
    const response = await fetch(PACK_PATHS[packId], {
      cache: "no-cache"
    });

    if (!response.ok) {
      throw new Error(
        `Unable to load the ${packId} content pack.`
      );
    }

    const pack = await response.json();

    if (
      !pack ||
      typeof pack !== "object" ||
      pack.id !== packId ||
      typeof pack.name !== "string" ||
      !Number.isInteger(pack.version) ||
      pack.version < 1
    ) {
      throw new Error(`The ${packId} pack has invalid metadata.`);
    }

    const truths = validatePromptCollection(pack.truths, {
      type: "truth",
      packId
    });

    const dares = validatePromptCollection(pack.dares, {
      type: "dare",
      packId
    });

    return {
      ...pack,
      truths,
      dares
    };
  })();

  packCache.set(packId, loading);

  try {
    return await loading;
  } catch (error) {
    packCache.delete(packId);
    throw error;
  }
}

export async function getEnabledPacks() {
  const setup = await getSetup();

  const enabledIds = Object.keys(PACK_PATHS).filter(
    packId => setup.packs[packId] === true
  );

  const results = await Promise.all(
    enabledIds.map(async packId => {
      try {
        return await loadPack(packId);
      } catch (error) {
        console.warn(`Skipping unavailable ${packId} pack:`, error);
        return null;
      }
    })
  );

  return results.filter(Boolean);
}

export async function getCustomPromptDeck(type) {
  if (type && !VALID_TYPES.includes(type)) {
    throw new Error("Prompt type must be truth or dare.");
  }

  const prompts = await getAllRecords("customPrompts");

  const matching = type
    ? prompts.filter(prompt => prompt.type === type)
    : prompts;

  return validatePromptCollection(matching).map(prompt => ({
    ...prompt,
    isCustom: true,
    packId: null,
    selectionWeight: 1
  }));
}

export async function getPromptDeck(type) {
  if (!VALID_TYPES.includes(type)) {
    throw new Error("Prompt type must be truth or dare.");
  }

  const [packs, customPrompts] = await Promise.all([
    getEnabledPacks(),
    getCustomPromptDeck(type)
  ]);

  const officialDecks = packs
    .map(pack => ({
      pack,
      prompts: pack[type === "truth" ? "truths" : "dares"]
    }))
    .filter(entry => entry.prompts.length > 0);

  const officialPrompts = officialDecks.flatMap(entry => {
    const weight = 1 / entry.prompts.length;

    return entry.prompts.map(prompt => ({
      ...prompt,
      isCustom: false,
      selectionWeight: weight
    }));
  });

  const availablePrompts = [
    ...officialPrompts,
    ...customPrompts
  ];

  if (availablePrompts.length > 0) {
    return availablePrompts;
  }

  return validatePromptCollection(
    PLACEHOLDER_PROMPTS[type],
    { type }
  ).map(prompt => ({
    ...prompt,
    isCustom: true,
    isPlaceholder: true,
    packId: null,
    selectionWeight: 1
  }));
}

export function getPromptSelectionWeight(prompt) {
  const weight = Number(prompt?.selectionWeight);

  if (!Number.isFinite(weight) || weight <= 0) {
    return 1;
  }

  return weight;
}

export function clearPackCache() {
  packCache.clear();
}
