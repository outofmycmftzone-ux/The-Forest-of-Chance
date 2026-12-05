const SELECTION_CYCLE_KEY = "__selectionCycle";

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

export function selectWeightedItem(
  items,
  getWeight = item => item?.selectionWeight ?? 1
) {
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

  const target =
    (randomInteger(0x100000000) / 0x100000000) * totalWeight;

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

function getSelectionCycle(playerCooldowns) {
  const cycle = playerCooldowns[SELECTION_CYCLE_KEY];

  if (
    !cycle ||
    !Array.isArray(cycle.playerIds) ||
    !Array.isArray(cycle.remainingPlayerIds)
  ) {
    return null;
  }

  return cycle;
}

function createSelectionCycle(players) {
  const playerIds = [
    ...new Set(players.map(player => player.id))
  ];

  return {
    playerIds,
    remainingPlayerIds: shuffleItems(playerIds)
  };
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

  const cooldownPool = available.length > 0 ? available : players;
  const eligibleIds = new Set(players.map(player => player.id));

  let cycle = getSelectionCycle(playerCooldowns);

  if (!cycle || cycle.remainingPlayerIds.length === 0) {
    cycle = createSelectionCycle(players);
  } else {
    // Keep the current cycle intact, but add any newly eligible players.
    const knownIds = new Set(cycle.playerIds);

    for (const player of players) {
      if (!knownIds.has(player.id)) {
        cycle.playerIds.push(player.id);
        cycle.remainingPlayerIds.push(player.id);
        knownIds.add(player.id);
      }
    }

    // Remove players who are no longer in the eligible pool.
    cycle.remainingPlayerIds = cycle.remainingPlayerIds.filter(
      playerId => eligibleIds.has(playerId)
    );
  }

  const remainingEligiblePlayers = players.filter(player =>
    cycle.remainingPlayerIds.includes(player.id)
  );

  const remainingAvailablePlayers = getPlayersOutsideCooldown(
    remainingEligiblePlayers,
    playerCooldowns,
    completedTurns
  );

  let selectionPool;

  if (remainingAvailablePlayers.length > 0) {
    // Prefer players who have not yet had a turn in this cycle.
    selectionPool = remainingAvailablePlayers;
  } else {
    // If the remaining cycle players are cooling down, choose any
    // available player rather than getting stuck.
    selectionPool = cooldownPool;
  }

  const selectedPlayer = selectRandomItem(selectionPool);

  // Remove the selected player from this cycle if they are in it.
  cycle.remainingPlayerIds = cycle.remainingPlayerIds.filter(
    playerId => playerId !== selectedPlayer.id
  );

  playerCooldowns[SELECTION_CYCLE_KEY] = cycle;

  return selectedPlayer;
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
  const count =
    minimum + randomInteger(upperLimit - minimum + 1);

  return shuffleItems(uniqueCandidates).slice(0, count);
}

export function getPlayerCooldownLength() {
  return 3;
}
