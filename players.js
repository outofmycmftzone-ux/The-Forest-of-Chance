import {
  getRecord,
  getAllRecords,
  saveRecord,
  runTransaction
} from "./database.js";

const DEFAULT_CONSENT = {
  intimate: false,
  flirty: false,
  sexual: false
};

function createId(prefix) {
  if (globalThis.crypto?.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  throw new Error("Secure ID generation is unavailable.");
}

function normalizeName(name) {
  return String(name ?? "").trim();
}

function validateName(name) {
  if (!name) {
    throw new Error("A player name is required.");
  }

  if (name.length > 40) {
    throw new Error("Player names cannot exceed 40 characters.");
  }

  return name;
}

function validatePhotoId(photoId) {
  if (photoId !== null && typeof photoId !== "string") {
    throw new Error("A photo ID must be a string or null.");
  }

  return photoId || null;
}

function normalizeConsent(consent = {}) {
  const source =
    consent && typeof consent === "object" && !Array.isArray(consent)
      ? consent
      : {};

  return {
    intimate: source.intimate === true,
    flirty: source.flirty === true,
    sexual: source.sexual === true
  };
}

function normalizePlayer(player) {
  if (!player || typeof player !== "object") {
    return player;
  }

  return {
    ...player,
    isPresent: player.isPresent !== false,
    consent: normalizeConsent(player.consent)
  };
}

function validateConsentChanges(consent) {
  if (
    !consent ||
    typeof consent !== "object" ||
    Array.isArray(consent)
  ) {
    throw new Error("Player consent preferences must be an object.");
  }

  const allowed = new Set(Object.keys(DEFAULT_CONSENT));

  for (const [category, enabled] of Object.entries(consent)) {
    if (!allowed.has(category)) {
      throw new Error(`Unknown consent category: ${category}`);
    }

    if (typeof enabled !== "boolean") {
      throw new Error(
        `Consent preference "${category}" must be true or false.`
      );
    }
  }

  return consent;
}

function createUpdatedPlayer(player, changes) {
  const existing = normalizePlayer(player);

  const updated = {
    ...existing,
    updatedAt: Date.now()
  };

  if (Object.prototype.hasOwnProperty.call(changes, "name")) {
    updated.name = validateName(normalizeName(changes.name));
  }

  if (Object.prototype.hasOwnProperty.call(changes, "photoId")) {
    updated.photoId = validatePhotoId(changes.photoId);
  }

  if (Object.prototype.hasOwnProperty.call(changes, "isPresent")) {
    updated.isPresent = Boolean(changes.isPresent);
  }

  if (Object.prototype.hasOwnProperty.call(changes, "consent")) {
    validateConsentChanges(changes.consent);

    updated.consent = {
      ...existing.consent,
      ...changes.consent
    };
  }

  if (Object.prototype.hasOwnProperty.call(changes, "partnerId")) {
    throw new Error(
      "Use setPlayerPartner to change a partner assignment."
    );
  }

  return updated;
}

export async function getPlayers() {
  const players = await getAllRecords("players");

  return players
    .map(normalizePlayer)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

export async function getPlayer(playerId) {
  if (!playerId) return null;

  const player = await getRecord("players", playerId);

  return player ? normalizePlayer(player) : null;
}

export async function createPlayer(name) {
  const timestamp = Date.now();

  const player = {
    id: createId("player"),
    name: validateName(normalizeName(name)),
    photoId: null,
    partnerId: null,
    isPresent: true,
    consent: { ...DEFAULT_CONSENT },
    createdAt: timestamp,
    updatedAt: timestamp
  };

  await saveRecord("players", player);

  return player;
}

export async function updatePlayer(playerId, changes = {}) {
  if (!playerId) {
    throw new Error("A player ID is required.");
  }

  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    throw new Error("Player changes must be an object.");
  }

  const existing = await getPlayer(playerId);

  if (!existing) {
    throw new Error("Player not found.");
  }

  const updated = createUpdatedPlayer(existing, changes);
  const photoChanged = existing.photoId !== updated.photoId;

  if (photoChanged) {
    await runTransaction(
      ["players", "photos"],
      "readwrite",
      stores => {
        stores.players.put(updated);

        if (existing.photoId) {
          stores.photos.delete(existing.photoId);
        }
      }
    );
  } else {
    await saveRecord("players", updated);
  }

  return updated;
}


async function preparePlayerPhoto(file) {
  if (!(file instanceof Blob) || !file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  if (file.size > 12 * 1024 * 1024) {
    throw new Error("Choose an image smaller than 12 MB.");
  }

  const image = await createImageBitmap(file);
  const maxDimension = 640;
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) {
    image.close?.();
    throw new Error("This browser could not process the photo.");
  }

  context.drawImage(image, 0, 0, width, height);
  image.close?.();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(result => {
      if (result) resolve(result);
      else reject(new Error("The photo could not be prepared."));
    }, "image/jpeg", 0.82);
  });

  return blob;
}

export async function getPlayerPhoto(playerId) {
  const player = await getPlayer(playerId);
  if (!player?.photoId) return null;

  const record = await getRecord("photos", player.photoId);
  return record?.blob || null;
}

export async function setPlayerPhoto(playerId, file) {
  if (!playerId) throw new Error("A player ID is required.");

  const player = await getPlayer(playerId);
  if (!player) throw new Error("Player not found.");

  const blob = await preparePlayerPhoto(file);
  const photoId = createId("photo");
  const timestamp = Date.now();
  const updated = {
    ...player,
    photoId,
    updatedAt: timestamp
  };

  await runTransaction(["players", "photos"], "readwrite", stores => {
    stores.photos.put({
      id: photoId,
      blob,
      type: "image/jpeg",
      updatedAt: timestamp
    });
    stores.players.put(updated);
    if (player.photoId) stores.photos.delete(player.photoId);
  });

  return updated;
}

export async function removePlayerPhoto(playerId) {
  if (!playerId) throw new Error("A player ID is required.");

  const player = await getPlayer(playerId);
  if (!player) throw new Error("Player not found.");
  if (!player.photoId) return player;

  const updated = {
    ...player,
    photoId: null,
    updatedAt: Date.now()
  };

  await runTransaction(["players", "photos"], "readwrite", stores => {
    stores.players.put(updated);
    stores.photos.delete(player.photoId);
  });

  return updated;
}

export async function setPlayerConsent(playerId, category, enabled) {
  if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONSENT, category)) {
    throw new Error(`Unknown consent category: ${category}`);
  }

  if (typeof enabled !== "boolean") {
    throw new Error("Consent preference must be true or false.");
  }

  return updatePlayer(playerId, {
    consent: {
      [category]: enabled
    }
  });
}

export async function setPlayerPartner(playerId, partnerId) {
  if (!playerId) {
    throw new Error("A player ID is required.");
  }

  if (partnerId === playerId) {
    throw new Error("A player cannot be their own partner.");
  }

  const player = await getPlayer(playerId);

  if (!player) {
    throw new Error("Player not found.");
  }

  if (partnerId !== null && partnerId !== undefined && partnerId !== "") {
    const partner = await getPlayer(partnerId);

    if (!partner) {
      throw new Error("The selected partner does not exist.");
    }

    const oldPlayerPartner = player.partnerId
      ? await getPlayer(player.partnerId)
      : null;

    const oldSelectedPartnerPartner = partner.partnerId
      ? await getPlayer(partner.partnerId)
      : null;

    const timestamp = Date.now();

    const updatedPlayer = {
      ...player,
      partnerId: partner.id,
      updatedAt: timestamp
    };

    const updatedPartner = {
      ...partner,
      partnerId: player.id,
      updatedAt: timestamp
    };

    const recordsToUpdate = new Map();

    if (
      oldPlayerPartner &&
      oldPlayerPartner.id !== partner.id &&
      oldPlayerPartner.partnerId === player.id
    ) {
      recordsToUpdate.set(oldPlayerPartner.id, {
        ...oldPlayerPartner,
        partnerId: null,
        updatedAt: timestamp
      });
    }

    if (
      oldSelectedPartnerPartner &&
      oldSelectedPartnerPartner.id !== player.id &&
      oldSelectedPartnerPartner.id !== oldPlayerPartner?.id &&
      oldSelectedPartnerPartner.partnerId === partner.id
    ) {
      recordsToUpdate.set(oldSelectedPartnerPartner.id, {
        ...oldSelectedPartnerPartner,
        partnerId: null,
        updatedAt: timestamp
      });
    }

    recordsToUpdate.set(player.id, updatedPlayer);
    recordsToUpdate.set(partner.id, updatedPartner);

    await runTransaction(
      ["players"],
      "readwrite",
      stores => {
        recordsToUpdate.forEach(record => {
          stores.players.put(record);
        });
      }
    );

    return {
      player: updatedPlayer,
      partner: updatedPartner
    };
  }

  const oldPartner = player.partnerId
    ? await getPlayer(player.partnerId)
    : null;

  const timestamp = Date.now();

  const updatedPlayer = {
    ...player,
    partnerId: null,
    updatedAt: timestamp
  };

  await runTransaction(
    ["players"],
    "readwrite",
    stores => {
      stores.players.put(updatedPlayer);

      if (oldPartner && oldPartner.partnerId === player.id) {
        stores.players.put({
          ...oldPartner,
          partnerId: null,
          updatedAt: timestamp
        });
      }
    }
  );

  return {
    player: updatedPlayer,
    partner: oldPartner
      ? {
          ...oldPartner,
          partnerId:
            oldPartner.partnerId === player.id
              ? null
              : oldPartner.partnerId,
          updatedAt: Date.now()
        }
      : null
  };
}

export async function removePlayer(playerId) {
  if (!playerId) {
    throw new Error("A player ID is required.");
  }

  const player = await getPlayer(playerId);

  if (!player) {
    return false;
  }

  const players = await getPlayers();
  const timestamp = Date.now();

  const affectedPlayers = players
    .filter(candidate =>
      candidate.id !== playerId &&
      candidate.partnerId === playerId
    )
    .map(candidate => ({
      ...candidate,
      partnerId: null,
      updatedAt: timestamp
    }));

  await runTransaction(
    ["players", "photos"],
    "readwrite",
    stores => {
      stores.players.delete(playerId);

      if (player.photoId) {
        stores.photos.delete(player.photoId);
      }

      affectedPlayers.forEach(candidate => {
        stores.players.put(candidate);
      });
    }
  );

  return true;
}

export async function setPlayerAttendance(playerId, isPresent) {
  return updatePlayer(playerId, { isPresent });
}

export async function getPresentPlayers() {
  const players = await getPlayers();

  return players.filter(player => player.isPresent === true);
}
