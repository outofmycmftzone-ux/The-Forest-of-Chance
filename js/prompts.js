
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
