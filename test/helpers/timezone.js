// Runs fn with the process time zone set to tz, then restores the previous one.
// Node re-reads TZ whenever process.env.TZ is assigned, so local-time Date
// methods inside fn see the new zone. Async functions keep the zone until
// their promise settles.
export function withTimezone(tz, fn) {
  const previous = process.env.TZ;
  const restore = () => {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  };
  process.env.TZ = tz;
  let result;
  try {
    result = fn();
  } catch (err) {
    restore();
    throw err;
  }
  if (result && typeof result.then === 'function') return result.finally(restore);
  restore();
  return result;
}
