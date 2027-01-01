/**
 * Computer golfers for a multiplayer round. Pure rules: who plays, when, and how well. No drawing and no network.
 * One player's browser plays them for everyone (see the multiplayer part of index.html).
 */
window.Bots = (() => {
  const SEATS = 8, COUNT = 3
  const ALONE = 15 // seconds without company before they join
  const PATIENCE = 40 // seconds a bot that is ahead waits for the others to swing

  /** How many bots to add for somebody who has been alone this long. They only join on the first hole, so nobody meets a bot with made-up scores. */
  const joining = (aloneFor, hole) => (aloneFor >= ALONE && hole === 0 ? COUNT : 0)

  /** How many of `bots` stay when this many real players have a place in the round. */
  const staying = (bots, players) => Math.max(0, Math.min(bots, SEATS - players))

  /**
   * What a bot does next. `hole` counts finished holes, and `players` are the real ones who are still playing.
   * play: at its usual pace. hurry: it is behind. linger: it has swung more often than anybody on its hole. wait: it is a hole ahead.
   */
  function pace(bot, players) {
    if (!players.length) return 'play'
    const level = players.filter((player) => player.hole >= bot.hole)
    if (!level.length) return 'wait'
    const beside = level.filter((player) => player.hole === bot.hole)
    if (!beside.length) return 'hurry'
    return bot.strokes > Math.max(...beside.map((player) => player.strokes)) ? 'linger' : 'play'
  }

  /** Is anybody running away with it: birdie or better on two of their last three holes? */
  const onFire = (players, pars) => players.some((scores) => scores.slice(-3).filter((n, i) => n < pars[scores.length - Math.min(3, scores.length) + i]).length >= 2)

  /**
   * How well a bot plays a hole: 0 ordinary, 1 good, 2 sharp. `roll` is a number from 0 to 1 that stays the same for that bot and hole,
   * so every swing on it is played alike. A player on fire brings out the best in all of them.
   */
  const form = (roll, hot) => (hot || roll > 0.7 ? 2 : roll > 0.2 ? 1 : 0)

  /** The line a sharp golfer picks: tries shots around the caddie's advice, and keeps the one that finishes best. */
  function best(Golf, hole, ball, advice) {
    const putt = advice.club.id === 'putter', at = Golf.CLUBS.indexOf(advice.club), pin = Math.atan2(hole.cup[0] - ball.x, hole.cup[1] - ball.z)
    const clubs = putt ? [advice.club] : Golf.CLUBS.slice(Math.max(Golf.lie(hole, ball.x, ball.z) === 'tee' ? 0 : 1, at - 1), Math.min(7, at + 2))
    const lines = putt ? [-0.08, -0.05, -0.025, 0, 0.025, 0.05, 0.08].map((d) => advice.heading + d) : [advice.heading - 0.07, advice.heading, advice.heading + 0.07, ...(Math.abs(pin - advice.heading) > 0.03 ? [pin] : [])]
    const powers = putt ? [0.85, 1, 1.15, 1.3] : [0.86, 0.95, 1.04]
    const worth = (shot) => {
      const q = { ...ball }
      Golf.hit(hole, q, shot.club, shot.heading, shot.power, 0)
      let end = ''
      for (let n = 0; !end && n < 9000; n++) end = Golf.step(hole, q)
      if (end === 'cup') return -100
      if (end === 'water' || end === 'out') return 1000
      return Golf.toCup(hole, q) + ({ rough: 12, sand: 18 }[Golf.lie(hole, q.x, q.z)] || 0)
    }
    let pick = advice, low = worth(advice)
    for (const club of clubs) for (const heading of lines) for (const p of powers) {
      const shot = { club, heading, power: Golf.clamp(advice.power * p, 0.02, 1) }, v = worth(shot)
      if (v < low) [pick, low] = [shot, v]
    }
    return pick
  }

  /** The caddie's advice, followed as well as an ordinary player would, or bettered by a player on form. */
  function swing(Golf, hole, ball, random = Math.random, level = 0) {
    const wobble = () => ((random() + random() + random() - 1.5) / 1.5) * [1, 0.5, 0.6][level]
    const advice = Golf.caddie(hole, ball)
    const { club, heading, power } = level === 2 ? best(Golf, hole, ball, advice) : advice
    const putt = club.id === 'putter'
    return {
      club,
      heading: heading + wobble() * (putt ? 0.07 : 0.1),
      power: Golf.clamp(power * (1 + wobble() * (putt ? 0.28 : 0.18)), 0.02, 1),
      miss: putt ? 0 : wobble() * 0.8,
    }
  }

  return { SEATS, PATIENCE, joining, staying, pace, onFire, form, swing }
})()
