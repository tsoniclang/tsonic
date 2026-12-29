import { startsWith } from "common:text";
import { createServer } from "node:net";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const unused = createServer();
    if (unused.address() !== null) throw new Error("unexpected address before listen");
    let closeMessage: string = "";
    try {
        await unused.close();
    } catch (error) {
        closeMessage = error.message;
    }
    if (!closeMessage.startsWith("ERR_SERVER_NOT_RUNNING")) throw new Error("expected ERR_SERVER_NOT_RUNNING");

    const server = createServer();
    if (server.maxConnections() !== 0) throw new Error("default limit");
    server.setMaxConnections(-1);
    if (server.maxConnections() !== -1) throw new Error("signed limit");
    server.setMaxConnections(5);
    const assigned = await server.listen(0, "127.0.0.1");
    try {
        const current = server.address();
        if (current === null) throw new Error("missing address after listen");
        if (current.port === 0 || current.port !== assigned.port) throw new Error("wrong assigned port");

        let listenMessage: string = "";
        const duplicate = server.listen(0, "127.0.0.1");
        try {
            await move(duplicate);
        } catch (error) {
            listenMessage = error.message;
        }
        if (!listenMessage.startsWith("ERR_SERVER_ALREADY_LISTEN")) throw new Error("expected ERR_SERVER_ALREADY_LISTEN for listen");
        const afterListen = server.address();
        if (afterListen === null || afterListen.port !== current.port) throw new Error("port changed after second listen");

        let pathMessage: string = "";
        const duplicatePath = server.listenPath("unused-local");
        try {
            await move(duplicatePath);
        } catch (error) {
            pathMessage = error.message;
        }
        if (!pathMessage.startsWith("ERR_SERVER_ALREADY_LISTEN")) throw new Error("expected ERR_SERVER_ALREADY_LISTEN for listenPath");
        const afterPath = server.address();
        if (afterPath === null || afterPath.port !== current.port) throw new Error("port changed after listenPath");
    } catch (error) {
        await server.close();
        throw move(error);
    }
    await server.close();
    await server.close();
    if (server.address() !== null) throw new Error("address not null after close");
    stdout().write("net-status ok\n");
}
