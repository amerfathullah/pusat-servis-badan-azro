import { connect, createServer, type AddressInfo, type Socket } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'

/** A connection to the Firestore emulator that a test can cut, like losing internet. */
export async function openConnection() {
  const sockets = new Set<Socket>()
  const answers = new Map<Socket, Socket>()
  let recording: Buffer[] | null = null
  const server = createServer((client) => {
    const upstream = connect(8080, '127.0.0.1')
    for (const [socket, other] of [[client, upstream], [upstream, client]] as const) {
      sockets.add(socket)
      socket.on('error', () => socket.destroy())
      socket.on('close', () => {
        sockets.delete(socket)
        answers.delete(socket)
        other.destroy()
      })
    }
    answers.set(upstream, client)
    upstream.on('data', (chunk: Buffer) => recording?.push(chunk))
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

  /** Keeps answers from reaching the app, like a slow connection, until the returned function runs. */
  const holdAnswers = () => {
    answers.forEach((client, upstream) => upstream.unpipe(client))
    return () => answers.forEach((client, upstream) => upstream.pipe(client))
  }
  /** Resolves once the database has answered while answers are held. */
  const answerHeld = async () => {
    while (![...answers.keys()].some((upstream) => upstream.readableLength > 0)) await delay(10)
    await delay(200)
  }
  /** Keeps everything the database answers from now on. The returned function gives it as text. */
  const recordAnswers = () => {
    const received: Buffer[] = []
    recording = received
    return () => Buffer.concat(received).toString()
  }
  return { port, cut, restore: () => listen(port), holdAnswers, answerHeld, recordAnswers }
}
