import { startsWith } from "common:text";
import { createServer, Socket, connect, ConnectOptions, connectPath } from "node:net";
import { stdout } from "node:process";

async function echo(socket: owned<Socket>): Task<void> {
    const request = await socket.read();
    if (request === null) throw new Error("empty request");
    await socket.end(move(request));
}

export async function main(): Task<void> {
    const server = createServer();
    let invalid = new ConnectOptions("127.0.0.1", 1);
    invalid.family = 5;
    let rejected: uint32 = 0;
    const listen = server.listen(65536);
    try { await move(listen); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    const listenPath = server.listenPath("");
    try { await move(listenPath); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; else throw move(error); }
    const open = connect(65536, "127.0.0.1");
    try { await move(open); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    const openPath = connectPath("");
    try { await move(openPath); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; else throw move(error); }
    const options = connect(invalid);
    try { await move(options); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; else throw move(error); }
    if (rejected !== 5) throw new Error("expected validation at await");
    const subscribed = server.onConnection(echo);
    const address = await server.listen(0, "127.0.0.1");
    try {
        const client = await connect(address.port, "127.0.0.1");
        try {
            let socketErrors: uint32 = 0;
            const reconnect = client.connect(65536, "127.0.0.1");
            try { await move(reconnect); }
            catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) socketErrors += 1; else throw move(error); }
            const onPath = client.connectPath("");
            try { await move(onPath); }
            catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) socketErrors += 1; else throw move(error); }
            const reconfigure = client.connect(invalid);
            try { await move(reconfigure); }
            catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) socketErrors += 1; else throw move(error); }
            if (socketErrors !== 3) throw new Error("expected validation at await");
            const waiting = client.read();
            const duplicate = client.read();
            client.close();
            try { const a = await move(duplicate); }
            catch (error) {
                if (error.message.startsWith("ERR_STREAM_BUSY")) stdout().write("busy\n");
                else stdout().write(error.message + "\n");
            }
            try { const b = await move(waiting); }
            catch (error) {
                if (error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE")) stdout().write("closed\n");
                else stdout().write(error.message + "\n");
            }
        } finally {
            client.close();
        }
    } finally {
        subscribed.close();
    }
    await server.close();
}
