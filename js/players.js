import {
  getRecord,
  getAllRecords,
  saveRecord,
  deleteRecord
} from "./database.js";

function createId(prefix) {
  if (crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function normalizeName(name) {
  return String(name ?? "").trim();
}

function validateName(name) {
  if (!name) {
    throw new Error("A player name is required.");
  }

  if (name.length > 40) {
    throw new Error("Player names must be 40 characters or fewer.");
  }

  return name;
}

export async function getPlayers() {
  const players = await getAllRecords("players");

  return players.sort((a, b) => a.createdAt - b.createdAt);
}

export async function getPlayer(playerId) {
  return getRecord("players", playerId);
}

export async function createPlayer(name) {
  const timestamp = Date.now();

  const player = {
    id: createId("player"),
    name: validateName(normalizeName(name)),
    photoId: null,
    partnerId: null,
    isPresent: true,
    createdAt: timestamp,
    updatedAt: timestamp
  };

  await saveRecord("players", player);
  return player;
}

export async function updatePlayer(playerId, changes) {
  const existing = await getPlayer(playerId);

  if (!existing) {
    throw new Error("That player could not be found.");
  }

  const updated = {
    ...existing,
    updatedAt: Date.now()
  };

  if (Object.hasOwn(changes, "name")) {
    updated.name = validateName(normalizeName(changes.name));
  }

  if (Object.hasOwn(changes, "photoId")) {
    updated.photoId = changes.photoId || null;
  }

  if (Object.hasOwn(changes, "isPresent")) {
    updated.isPresent = Boolean(changes.isPresent);
  }

  await saveRecord("players", updated);
  return updated;
}

export async function setPlayerPartner(playerId, partnerId) {
  if (playerId === partnerId) {
    throw new Error("A player cannot be their own partner.");
  }

  const player = await getPlayer(playerId);

  if (!player) {
    throw new Error("That player could not be found.");
  }

  if (partnerId) {
    const partner = await getPlayer(partnerId);

    if (!partner) {
      throw new Error("The selected partner could not be found.");
    }
  }

  const timestamp = Date.now();

  const updatedPlayer = {
    ...player,
    partnerId: partnerId || null,
    updatedAt: timestamp
  };

  await saveRecord("players", updatedPlayer);

  if (player.partnerId && player.partnerId !== partnerId) {
    const previousPartner = await getPlayer(player.partnerId);

    if (previousPartner?.partnerId === playerId) {
      await saveRecord("players", {
        ...previousPartner,
        partnerId: null,
        updatedAt: timestamp
      });
    }
  }

  if (partnerId) {
    const partner = await getPlayer(partnerId);

    if (partner.partnerId && partner.partnerId !== playerId) {
      const previousPartner = await getPlayer(partner.partnerId);

      if (previousPartner?.partnerId === partnerId) {
        await saveRecord("players", {
          ...previousPartner,
          partnerId: null,
          updatedAt: timestamp
        });
      }
    }

    await saveRecord("players", {
      ...partner,
      partnerId: playerId,
      updatedAt: timestamp
    });
  }

  return getPlayer(playerId);
}

export async function removePlayer(playerId) {
  const player = await getPlayer(playerId);

  if (!player) return;

  if (player.partnerId) {
    const partner = await getPlayer(player.partnerId);

    if (partner?.partnerId === playerId) {
      await saveRecord("players", {
        ...partner,
        partnerId: null,
        updatedAt: Date.now()
      });
    }
  }

  if (player.photoId) {
    await deleteRecord("photos", player.photoId);
  }

  await deleteRecord("players", playerId);
}

export async function setPlayerAttendance(playerId, isPresent) {
  return updatePlayer(playerId, { isPresent });
}

export async function getPresentPlayers() {
  const players = await getPlayers();
  return players.filter(player => player.isPresent);
}