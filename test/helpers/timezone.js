// Runs fn with the process time zone set to tz, then restores the previous one.
// Node re-reads TZ whenever process.env.TZ is assigned, so local-time Date
// methods inside fn see the new zone.
export function withTimezone(tz, fn) {
  const previous = process.env.TZ;
  process.env.TZ = tz;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}
