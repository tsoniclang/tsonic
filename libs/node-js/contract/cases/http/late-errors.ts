import { Rc } from "common:rc";
import { createServer, request, RequestOptions, IncomingMessage, ServerResponse } from "node:http";
import { EventEmitter, once } from "node:events";
import { setImmediate as turn } from "node:timers/promises";
import { stdout } from "node:process";

async function start(events: owned<Rc<EventEmitter<string>>>, watch: boolean): Task<void> {
    const server = createServer();
    server.onRequest(async (request: owned<IncomingMessage>, response: owned<ServerResponse>): Task<void> => {
        await response.end("ok");
    });
    const address = await server.listen(0, "127.0.0.1");
    let options = new RequestOptions("127.0.0.1", address.port);
    const client = request(options);
    client.setHeader("Connection", "close");
    const closed = once(events.value, "closed");
    const close = events.clone();
    client.onClose(move((): void => { close.value.emit("closed", "ok"); }));
    if (watch) {
        const notify = events.clone();
        client.onError(move((error: Error): void => {
            notify.value.emit("observed", error.message);
        }));
    }
    for (const name of ["first", "second"]) {
        const label = name.clone();
        const pending = events.clone();
        client.onResponse(move(async (input: owned<IncomingMessage>): Task<void> => {
            const task = pending.clone();
            const id = label.clone();
            await once(task.value, id);
            task.value.emit("finished", id);
            throw new Error(id);
        }));
    }
    await client.end();
    const response = await client.response();
    while ((await response.read()) !== null) {}
    await move(closed);
    await server.close();
}

async function run(watch: boolean): Task<void> {
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    await start(events.clone(), watch);
    for (const label of ["first", "second"]) {
        const observed = watch ? once(events.value, "observed") : null;
        const finished = once(events.value, "finished");
        if (!events.value.emit(label, "fail")) throw new Error("handler missing");
        if ((await move(finished)) !== label) throw new Error("handler order");
        if (observed !== null && (await move(observed)) !== label) throw new Error("missing failure");
        await turn();
    }
}

export async function main(): Task<void> {
    await run(true);
    await run(false);
    stdout().write("late failures observed\n");
}
