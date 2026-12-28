const MINUTE = 60_000
const HOUR = 60 * MINUTE

const LIMITS = {
  rooms: 10,
  devices: 8,
  roomsPerHour: 5,
  messagesPerSecond: 10,
  messageBytes: 16 * 1024,
  unusedFor: HOUR,
  openFor: 6 * HOUR,
  // Random rounds only.
  newcomersFor: 10 * MINUTE,
  emptyFor: 2 * MINUTE,
}

// Both environments share one free allowance, so staging gets few rooms, but testing opens them often.
const STAGING = { rooms: 3, roomsPerHour: 30 }

/** Why each limit is what it is: docs/decisions/0007-realtime.md. The tests shorten the times through env.LIMITS. */
export const limits = (env) => ({ ...LIMITS, ...(env.ENVIRONMENT === 'stag' ? STAGING : {}), ...env.LIMITS })
