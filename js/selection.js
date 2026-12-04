
const PLAYER_COOLDOWN_TURNS = 3;

function secureRandomInteger(maximum) {
  if (!Number.isSafeInteger(maximum) || maximum < 1) {
    throw new Error("A positive maximum is required.");
  }

  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("Secure random number generation is unavailable.");
  }

  const range = 0x100000000;
  const limit = range - (range % maximum);
  const values = new Uint32Array(1);

  let value;

  do {
    crypto.getRandomValues(values);
    value = values[0];
  } while (value >= limit);

  return value % maximum;
}

function getLastSelectedTurn(player, playerCooldowns) {
  const cooldown = playerCooldowns?.[player.id];

  if (typeof cooldown === "number") {
    return cooldown;
  }

  if (Number.isInteger(cooldown?.lastSelectedTurn)) {
    return cooldown.lastSelectedTurn;
  }

  return null;
}

export function selectRandomItem(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  return items[secureRandomInteger(items.length)];
}

export function shuffleItems(items) {
  if (!Array.isArray(items)) {
    throw new Error("Shuffle requires an array.");
  }

  const shuffled = [...items];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = secureRandomInteger(i + 1);

    [shuffled[i], shuffled[j]] = [
      shuffled[j],
      shuffled[i]
    ];
  }

  return shuffled;
}

export function getPlayersOutsideCooldown(
  players,
  playerCooldowns = {},
  completedTurns = 0
) {
  if (!Array.isArray(players)) {
    return [];
  }

  return players.filter(player => {
    const lastSelectedTurn = getLastSelectedTurn(
      player,
      playerCooldowns
    );

    if (lastSelectedTurn === null) {
      return true;
    }

    return (
      completedTurns - lastSelectedTurn >=
      PLAYER_COOLDOWN_TURNS
    );
  });
}

export function selectRandomPlayer(
  players,
  playerCooldowns = {},
  completedTurns = 0
) {
  if (!Array.isArray(players) || players.length === 0) {
    return null;
  }

  if (!Number.isInteger(completedTurns) || completedTurns < 0) {
    throw new Error("Completed turns must be a non-negative integer.");
  }

  const availablePlayers = getPlayersOutsideCooldown(
    players,
    playerCooldowns,
    completedTurns
  );

  if (availablePlayers.length > 0) {
    return selectRandomItem(availablePlayers);
  }

  const oldestSelection = Math.min(
    ...players.map(player => {
      return getLastSelectedTurn(player, playerCooldowns) ?? -1;
    })
  );

  const fallbackPlayers = players.filter(player => {
    return (
      (getLastSelectedTurn(player, playerCooldowns) ?? -1) ===
      oldestSelection
    );
  });

  return selectRandomItem(fallbackPlayers);
}

export function selectRandomPrompt(
  prompts,
  options = {}
) {
  if (!Array.isArray(prompts) || prompts.length === 0) {
    return null;
  }

  const {
    excludedPromptIds = [],
    allowedPromptIds = null
  } = options;

  const excluded = new Set(excludedPromptIds);

  let candidates = prompts.filter(prompt =>
    prompt?.id && !excluded.has(prompt.id)
  );

  if (Array.isArray(allowedPromptIds)) {
    const allowed = new Set(allowedPromptIds);

    candidates = candidates.filter(prompt =>
      allowed.has(prompt.id)
    );
  }

  return selectRandomItem(candidates);
}

export function selectRandomParticipants(
  candidates,
  minimum,
  maximum
) {
  if (!Array.isArray(candidates)) {
    throw new Error("Participant candidates must be an array.");
  }

  if (
    !Number.isInteger(minimum) ||
    !Number.isInteger(maximum) ||
    minimum < 0 ||
    maximum < minimum
  ) {
    throw new Error("Invalid participant selection limits.");
  }

  const uniqueCandidates = [
    ...new Map(
      candidates
        .filter(player => player?.id)
        .map(player => [player.id, player])
    ).values()
  ];

  if (uniqueCandidates.length < minimum) {
    return null;
  }

  const upperLimit = Math.min(
    maximum,
    uniqueCandidates.length
  );

  const count = minimum + secureRandomInteger(
    upperLimit - minimum + 1
  );

  return shuffleItems(uniqueCandidates).slice(0, count);
}

export function getPlayerCooldownLength() {
  return PLAYER_COOLDOWN_TURNS;
}
