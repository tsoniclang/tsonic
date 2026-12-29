import { startsWith } from "common:text";
import { createServer, connect, ServerHttp2Stream } from "node:http2";
import { Headers } from "node:http";
import { stdout } from "node:process";

async function reply(stream: owned<ServerHttp2Stream>, headers: owned<Headers>): Task<void> {
    const path = headers.get(":path") ?? "";
    if (path === "/cancel") {
        stream.closeWithCode(8);
    } else if (path === "/client") {
        stream.close();
    } else {
        let response = new Headers();
        response.set(":status", "204");
        stream.respond(response, true);
    }
}

async function failed(wait: owned<Task<Headers>>): Task<string> {
    try {
        const headers = await move(wait);
        throw new Error("response survived reset");
    } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:") &&
            !error.message.startsWith("ERR_HTTP2_STREAM_ERROR:")) throw move(error);
        return error.message;
    }
}

export async function main(): Task<void> {
    const server = createServer();
    const listener = server.onStream(reply);
    const address = await server.listen(0, "127.0.0.1");
    const session = await connect(`http://127.0.0.1:${address.port}`);
    {
        let headers = new Headers();
        headers.set(":method", "GET");
        headers.set(":path", "/cancel");
        const first = session.request(headers);
        const a = first.responseHeaders();
        const b = first.responseHeaders();
        const reason = await failed(move(a));
        if (await failed(move(b)) !== reason) throw new Error("different failures");
        if (!first.closed() && !first.destroyed()) throw new Error("still active");
        first.closeWithCode(0);

        headers.set(":path", "/client");
        const second = session.request(headers);
        const pending = second.responseHeaders();
        second.closeWithCode(8);
        await failed(move(pending));
        second.close();

        headers.set(":path", "/done");
        const third = session.request(headers);
        const status = await third.responseHeaders();
        if ((status.get(":status") ?? "") !== "204") throw new Error("recovery");
        if (await third.read() !== null) throw new Error("unexpected data");
    }
    await session.close();
    listener.close();
    await server.close();
    stdout().write("cancelled and recovered\n");
}
