
function randomInteger(maxExclusive) {
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error("A positive integer range is required.");
  }

  const cryptoObject = globalThis.crypto;

  if (!cryptoObject?.getRandomValues) {
    throw new Error("Secure random selection is unavailable.");
  }

  const range = 0x100000000;
  const limit = range - (range % maxExclusive);
  const values = new Uint32Array(1);

  let value;

  do {
    cryptoObject.getRandomValues(values);
    value = values[0];
  } while (value >= limit);

  return value % maxExclusive;
}

export function selectRandomItem(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("There are no eligible options to select.");
  }

  return items[randomInteger(items.length)];
}

export function shuffleItems(items) {
  if (!Array.isArray(items)) {
    throw new Error("A list is required.");
  }

  const shuffled = [...items];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInteger(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}

export function selectWeightedItem(items, getWeight = item => item?.selectionWeight ?? 1) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("There are no eligible options to select.");
  }

  const weighted = items.map(item => {
    const weight = Number(getWeight(item));

    if (!Number.isFinite(weight) || weight <= 0) {
      throw new Error("Every selection weight must be positive.");
    }

    return { item, weight };
  });

  const totalWeight = weighted.reduce(
    (total, entry) => total + entry.weight,
    0
  );

  if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
    throw new Error("The total selection weight is invalid.");
  }

  const target = (randomInteger(0x100000000) / 0x100000000) * totalWeight;

  let cumulativeWeight = 0;

  for (const entry of weighted) {
    cumulativeWeight += entry.weight;

    if (target < cumulativeWeight) {
      return entry.item;
    }
  }

  return weighted[weighted.length - 1].item;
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
    const cooldown = playerCooldowns[player.id];

    if (!cooldown) {
      return true;
    }

    const lastSelectedTurn = Number(cooldown.lastSelectedTurn);

    if (!Number.isFinite(lastSelectedTurn)) {
      return true;
    }

    return completedTurns - lastSelectedTurn >= 3;
  });
}

export function selectRandomPlayer(
  players,
  playerCooldowns = {},
  completedTurns = 0
) {
  if (!Array.isArray(players) || players.length === 0) {
    throw new Error("There are no eligible players.");
  }

  const available = getPlayersOutsideCooldown(
    players,
    playerCooldowns,
    completedTurns
  );

  // Respect cooldowns first, then favor players who have gone longest
  // without a turn. Randomize only among equally recent candidates.
  const pool = available.length > 0 ? available : players;

  const lastSelectedTurn = player => {
    const value = Number(
      playerCooldowns[player.id]?.lastSelectedTurn
    );

    return Number.isFinite(value) ? value : -1;
  };

  const oldestTurn = Math.min(
    ...pool.map(lastSelectedTurn)
  );

  const oldestPlayers = pool.filter(
    player => lastSelectedTurn(player) === oldestTurn
  );

  return selectRandomItem(oldestPlayers);
}

export function selectRandomParticipants(
  candidates,
  minimum,
  maximum
) {
  if (!Array.isArray(candidates)) {
    throw new Error("A participant list is required.");
  }

  if (
    !Number.isSafeInteger(minimum) ||
    !Number.isSafeInteger(maximum) ||
    minimum < 0 ||
    maximum < minimum
  ) {
    throw new Error("Participant limits are invalid.");
  }

  const uniqueCandidates = [
    ...new Map(
      candidates
        .filter(candidate => candidate?.id)
        .map(candidate => [candidate.id, candidate])
    ).values()
  ];

  if (uniqueCandidates.length < minimum) {
    throw new Error("There are not enough eligible participants.");
  }

  const upperLimit = Math.min(maximum, uniqueCandidates.length);
  const count = minimum + randomInteger(upperLimit - minimum + 1);

  return shuffleItems(uniqueCandidates).slice(0, count);
}

export function getPlayerCooldownLength() {
  return 3;
}
