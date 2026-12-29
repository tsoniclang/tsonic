import { Rc } from "common:rc";
import { Buffer } from "node:buffer";
import { EventEmitter, once } from "node:events";
import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const signal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const stop = signal.clone();
    const server = createServer(
        move(async (input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> => {
            const path = input.url ?? "";
            if (path === "/stop") {
                const publish = stop.clone();
                await output.end("ok");
                publish.value.emit("stop", "ok");
            } else if (path === "/small") {
                await output.end(Buffer.alloc(32, 65));
            } else if (path === "/large") {
                await output.end(Buffer.alloc(8388608, 65));
            } else {
                throw new Error("unexpected request");
            }
        }),
    );
    const done = once(signal.value, "stop");
    const address = await server.listen(0, "127.0.0.1");
    stdout().write(`${address.port}\n`);
    await move(done);
    await server.close();
}
