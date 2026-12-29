# 7. Playing across devices

## Context

Some games need several devices to agree: a phone that hosts a quiz on a TV, or golfers who each play from their own phone. They may be in one room or far apart. The hosting has to stay free, and a mistake or a stranger must not be able to run up a bill.

## Decision

- **A relay passes messages between the devices in a room.** The game still runs in a browser: the host's, or each player's for their own part. The relay checks who may send what, remembers the latest of each, and knows no game's rules, so a new game doesn't change it.
  - Connecting browsers directly (WebRTC) was rejected. It fails between some networks without a relay anyway.
  - Cloud Run was rejected for this. It is billed for as long as anyone is connected, and two devices of one room could reach different instances.
- **It is a Worker of its own**, `services/realtime`, with a Durable Object for each room. The site's Worker hands it `/api/rooms` over a service binding, so the browser stays on one origin and the relay has no address of its own.
  - The site's Worker returns its answer untouched, because a WebSocket's can't be copied to add a header.
- **A device joins with a code and a role**: `stage`, `host` or `player`.
  - Whoever opens the room is its host, and controls and ends it.
  - A stage only watches. It can be any device with the code, such as a TV's browser or a spare phone that is cast.
  - The host gets a private key on opening the room and a player on joining it. `public/room.js` keeps it, so that a phone that was locked comes back as the same one.
- **A random round has no host** (ROOMS-7). A browser asks for one, and the lobby answers with an open round that has space, or a new one.
  - Everyone is a player, and what they share, such as the course, is worked out from the round's code. So nobody's phone has to stay awake.
  - A player who drops out keeps their place. The round closes soon after the last one goes, or empty rounds would use up the cap.
  - Bots keep a golfer company until real players need the space (`public/fairway-finder/bots.js`). The relay knows nothing of them, so they never take a player's place.
    - One player's browser plays them and sends them with its own player. When that phone is locked or leaves, another takes over from the last copy.
  - Other players' golf carts aren't drawn, because sending where they are would take several messages a second.
  - The players are strangers, so the game gives them names, has no chat, and checks everything it draws from another player.
- **Friends' games share their room screens**, `public/party.js`: starting a room, joining with a code, who is here, the big screen and playing again. The host's phone runs the game and also plays.
  - In a show with one host, as in Slightly Richer-aire, players are the audience. A vote goes to the host alone, and the others learn only that it arrived until voting closes.
  - Devices' clocks differ, so the host sends the time left, never a time of day.
- **A game can last for days** (Word Tiles). It asks for a room that closes after three days without use, or a week in all, instead of an hour and six hours (ROOMS-5).
  - Such rooms have a cap of their own, so they never take the other games' places. A room nobody else has joined keeps the short limits.
  - Phones are locked most of that time, so no phone runs the game. The room has the seed, every device keeps the list of turns and works out the rest, and the longest list wins.
  - So a player who reads what their browser was sent could work out the others' tiles. The page never shows them. Hiding them properly would need a server that knows the game's rules.
- **A room sleeps between messages** (the WebSocket Hibernation API), because the free plan charges for the time a room is awake. So it sets no timers, keeps what must last in storage, and answers a device's check that the line is alive without waking.
- **A refusal is a last message, `bye`, with the reason**, not a close code. Browsers can't read why a WebSocket was refused, and the runtime can hold a close back for about ten seconds.
- **Everything is limited** (ROOMS-5, [6](0006-behaviour-contract.md); the numbers are in `worker/limits.js`). One object, the lobby, hands out every code, which makes the cap on open rooms exact.
  - Staging shares the account's free allowance, so it gets three rooms, but may open them more often.
  - The lobby keeps a caller's address for up to an hour or two, only to count how many rooms it opened.
- **Tests and `moon run :dev` run it in Miniflare**, Cloudflare's own runtime on the local machine, without `wrangler`.

## Consequences

- **On the free plan it can't cost anything.** Past the daily allowance (about 28 hours of rooms awake) it stops until midnight UTC, and games on one device still work. On a paid plan the caps would no longer be enough by themselves: add a daily limit on room time first.
- A game must not send the relay anything a stage shouldn't show yet, such as an answer. Everyone in the room gets what the host sends. What one player alone may know has to be hidden from the others, as Slightly Richer-aire does with a 50:50.
- The host's browser works out the score, so a result that reaches a shared leaderboard can't be trusted.
