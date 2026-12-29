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

  /** The caddie's advice, followed as well as an ordinary player would. */
  function swing(Golf, hole, ball, random = Math.random) {
    const wobble = () => (random() + random() + random() - 1.5) / 1.5
    const { club, heading, power } = Golf.caddie(hole, ball)
    const putt = club.id === 'putter'
    return {
      club,
      heading: heading + wobble() * (putt ? 0.07 : 0.1),
      power: Golf.clamp(power * (1 + wobble() * (putt ? 0.28 : 0.18)), 0.02, 1),
      miss: putt ? 0 : wobble() * 0.8,
    }
  }

  return { SEATS, PATIENCE, joining, staying, pace, swing }
})()
