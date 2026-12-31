import { connect, createServer, type AddressInfo, type Socket } from 'node:net'

/** A connection to the Firestore emulator that a test can cut, like losing internet. */
export async function openConnection() {
  const sockets = new Set<Socket>()
  const server = createServer((client) => {
    const upstream = connect(8080, '127.0.0.1')
    for (const [socket, other] of [[client, upstream], [upstream, client]] as const) {
      sockets.add(socket)
      socket.on('error', () => socket.destroy())
      socket.on('close', () => {
        sockets.delete(socket)
        other.destroy()
      })
    }
    client.pipe(upstream).pipe(client)
  })
  const listen = (port: number) => new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))
  await listen(0)
  const { port } = server.address() as AddressInfo

  const cut = () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve())
      sockets.forEach((socket) => socket.destroy())
    })
  return { port, cut, restore: () => listen(port) }
}
