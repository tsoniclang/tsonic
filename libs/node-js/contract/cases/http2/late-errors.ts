import { Rc } from "common:rc";
import { createServer, connect, ServerHttp2Session } from "node:http2";
import { EventEmitter, once } from "node:events";
import { setImmediate as turn } from "node:timers/promises";
import { stdout } from "node:process";

async function start(events: owned<Rc<EventEmitter<string>>>, watch: boolean): Task<void> {
    const server = createServer();
    if (watch) {
        const notify = events.clone();
        server.onError(move((error: Error): void => {
            notify.value.emit("observed", error.message);
        }));
    }
    for (const name of ["first", "second"]) {
        const label = name.clone();
        const pending = events.clone();
        server.onSession(move(async (input: owned<ServerHttp2Session>): Task<void> => {
            const task = pending.clone();
            const id = label.clone();
            await once(task.value, id);
            task.value.emit("finished", id);
            throw new Error(id);
        }));
    }
    const address = await server.listen(0, "127.0.0.1");
    const peer = await connect(`http://127.0.0.1:${address.port}`);
    await peer.close();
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
