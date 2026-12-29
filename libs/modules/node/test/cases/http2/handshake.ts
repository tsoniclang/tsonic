import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createServer, Socket } from "node:net";
import { connect } from "node:http2";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const received = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const seen = received.clone();
    const server = createServer();
    const listener = server.onConnection(move(async (socket: owned<Socket>): Task<void> => {
        const signal = seen.clone();
        const chunk = await socket.read();
        if (chunk !== null && chunk.len() > 0) signal.value.store(true);
        socket.close();
    }));
    const address = await server.listen(0, "127.0.0.1");
    try {
        const session = await connect(`http://127.0.0.1:${address.port}`);
        session.destroy();
        throw new Error("connected without peer settings");
    } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:") &&
            !error.message.startsWith("ECONNRESET:")) throw move(error);
    }
    if (!received.value.load()) throw new Error("no handshake");
    listener.close();
    await server.close();
    stdout().write("http2-handshake ok\n");
}
