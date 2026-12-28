/**
 * Disconnects a device for good, saying why. The reason goes in a message because the runtime can hold back
 * the close itself for about ten seconds, until the room sleeps, when another device's message caused it.
 */
export function close(socket, reason) {
  socket.send(JSON.stringify({ t: 'bye', reason }))
  socket.close(1000, reason)
}

/** A browser can't read why a WebSocket request failed, so this opens one to say it. */
export function refuse(reason) {
  const { 0: client, 1: server } = new WebSocketPair()
  server.accept()
  close(server, reason)
  return new Response(null, { status: 101, webSocket: client })
}
