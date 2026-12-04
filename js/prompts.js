import { getAllRecords } from "./database.js";
import { getSetup } from "./setup.js";

const PACK_PATHS = {
  classic: "../data/packs/classic.json",
  unfiltered: "../data/packs/unfiltered.json",
  intimate: "../data/packs/intimate.json",
  wildcard: "../data/packs/wildcard.json"
};

const VALID_TYPES = ["truth", "dare"];
const VALID_PRIVACY = ["group", "private"];
const VALID_SELECTIONS = ["none", "manual", "random"];

const packCache = new Map();

function validateRequirements(requirements = {}) {
  const participants = requirements.additionalParticipants || {};

  const minimum = Number(participants.minimum ?? 0);
  const maximum = Number(participants.maximum ?? 0);
  const selection = participants.selection || "none";
  const privacy = requirements.privacy || "group";

  if (
    !Number.isInteger(minimum) ||
    !Number.isInteger(maximum) ||
    minimum < 0 ||
    maximum < minimum
  ) {
    throw new Error("Invalid participant requirements.");
  }

  if (!VALID_SELECTIONS.includes(selection)) {
    throw new Error("Invalid participant selection method.");
  }

  if (!VALID_PRIVACY.includes(privacy)) {
    throw new Error("Invalid prompt privacy setting.");
  }

  if (minimum === 0 && maximum === 0 && selection !== "none") {
    throw new Error("Prompts without additional participants must use none selection.");
  }

  if (maximum > 0 && selection === "none") {
    throw new Error("Prompts requiring additional participants need a selection method.");
  }

  if (
    privacy === "private" &&
    !Array.isArray(requirements.boundaries)
  ) {
    throw new Error("Private prompts must define their required boundaries.");
  }

  return {
    partnerRequired: Boolean(requirements.partnerRequired),
    boundaries: Array.isArray(requirements.boundaries)
      ? [...new Set(requirements.boundaries)]
      : [],
    additionalParticipants: {
      minimum,
      maximum,
      selection,
      allowAssignedPartners: Boolean(participants.allowAssignedPartners)
    },
    privacy
  };
}

function validatePrompt(prompt, expectedPackId) {
  if (!prompt || typeof prompt !== "object") {
    throw new Error("Invalid prompt entry.");
  }

  if (!prompt.id || !VALID_TYPES.includes(prompt.type)) {
    throw new Error("Prompt is missing a valid ID or type.");
  }

  if (typeof prompt.text !== "string" || !prompt.text.trim()) {
    throw new Error(`Prompt ${prompt.id} has no text.`);
  }

  if (expectedPackId && prompt.packId !== expectedPackId) {
    throw new Error(`Prompt ${prompt.id} belongs to the wrong pack.`);
  }

  return {
    ...prompt,
    text: prompt.text.trim(),
    requirements: validateRequirements(prompt.requirements)
  };
}

function validatePack(pack, expectedId) {
  if (!pack || typeof pack !== "object") {
    throw new Error("Invalid content pack.");
  }

  if (
    pack.id !== expectedId ||
    !Number.isInteger(pack.version) ||
    pack.version < 1
  ) {
    throw new Error(`Invalid metadata for the ${expectedId} pack.`);
  }

  if (!Array.isArray(pack.truths) || !Array.isArray(pack.dares)) {
    throw new Error(`The ${expectedId} pack needs truth and dare arrays.`);
  }

  const prompts = [
    ...pack.truths.map(prompt => ({ ...prompt, type: "truth" })),
    ...pack.dares.map(prompt => ({ ...prompt, type: "dare" }))
  ];

  const validated = prompts.map(prompt =>
    validatePrompt(
      { ...prompt, packId: pack.id },
      expectedId
    )
  );

  const ids = new Set();

  validated.forEach(prompt => {
    if (ids.has(prompt.id)) {
      throw new Error(`Duplicate prompt ID: ${prompt.id}`);
    }

    ids.add(prompt.id);
  });

  return {
    ...pack,
    truths: validated.filter(prompt => prompt.type === "truth"),
    dares: validated.filter(prompt => prompt.type === "dare")
  };
}

export async function loadPack(packId, forceReload = false) {
  if (!Object.hasOwn(PACK_PATHS, packId)) {
    throw new Error(`Unknown content pack: ${packId}`);
  }

  if (!forceReload && packCache.has(packId)) {
    return packCache.get(packId);
  }

  const response = await fetch(PACK_PATHS[packId]);

  if (!response.ok) {
    throw new Error(`Could not load the ${packId} content pack.`);
  }

  const data = await response.json();
  const pack = validatePack(data, packId);

  packCache.set(packId, pack);

  return pack;
}

export async function loadAllPacks(forceReload = false) {
  const packIds = Object.keys(PACK_PATHS);

  const packs = await Promise.all(
    packIds.map(packId => loadPack(packId, forceReload))
  );

  return Object.fromEntries(
    packs.map(pack => [pack.id, pack])
  );
}

export async function getEnabledPacks() {
  const setup = await getSetup();
  const allPacks = await loadAllPacks();

  return Object.values(allPacks).filter(
    pack => setup.packs[pack.id] === true
  );
}

export async function getCustomPromptDeck() {
  const prompts = await getAllRecords("customPrompts");

  return prompts.map(prompt => ({
    ...validatePrompt(prompt),
    packId: null,
    isCustom: true
  }));
}

export async function getPromptDeck(type) {
  if (!VALID_TYPES.includes(type)) {
    throw new Error("Prompt type must be truth or dare.");
  }

  const enabledPacks = await getEnabledPacks();
  const customPrompts = await getCustomPromptDeck();

  const officialPrompts = enabledPacks.flatMap(pack =>
    type === "truth" ? pack.truths : pack.dares
  );

  const customDeck = customPrompts.filter(
    prompt => prompt.type === type
  );

  return [...officialPrompts, ...customDeck];
}

export async function validatePromptCollection(prompts, type) {
  if (!Array.isArray(prompts)) {
    throw new Error("Prompt collection must be an array.");
  }

  return prompts.map(prompt =>
    validatePrompt({ ...prompt, type })
  );
}

export function clearPackCache() {
  packCache.clear();
}