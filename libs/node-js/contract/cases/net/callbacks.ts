import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createServer, connect, Socket } from "node:net";
import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";

async function accept(socket: owned<Socket>): Task<void> {
    await socket.read();
    socket.close();
}

function failEarly(): Task<void> { throw new Error("idle socket"); }

async function run(synchronous: boolean): Task<void> {
    const server = createServer(accept);
    const address = await server.listen(0, "127.0.0.1");
    const client = await connect(address.port, "127.0.0.1");
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const closed = events.clone();
    client.onClose(move((error: boolean): void => { closed.value.emit("closed", "done"); }));
    const first = once(events.value, "closed");
    client.close();
    await move(first);
    const connected = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const online = connected.clone();
    const reconnect = client.onConnect(move(async (): Task<void> => { online.value.store(true); }));
    await client.connect(address.port, "127.0.0.1");
    if (!connected.value.load()) throw new Error("missing connect event");
    reconnect.close();
    const failed = events.clone();
    const unexpected = client.onError(move((error: Error): void => {
        failed.value.emit("error text", error.message);
    }));
    const timeout = synchronous ? client.onTimeout(failEarly)
        : client.onTimeout(async (): Task<void> => { throw new Error("idle socket"); });
    const message = once(events.value, "error text");
    const second = once(events.value, "closed");
    client.setTimeout(30);
    if ((await move(message)) !== "idle socket") throw new Error("wrong timeout error");
    await move(second);
    try { await client.finished(); throw new Error("lost listener failure"); }
    catch (error) { if (error.message !== "idle socket") throw move(error); }
    if (!client.isDestroyed()) throw new Error("failed connection still open");
    unexpected.close();
    timeout.close();
    await server.close();
}

export async function main(): Task<void> {
    await run(false);
    await run(true);
    stdout().write("reconnect and timeout\n");
}
