import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { createServer, Socket, connect, connectPath, ConnectOptions, setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";

function reject(socket: owned<Socket>): Task<void> { throw new Error("accept failed"); }

async function check(task: owned<Task<Socket>>, code: string): Task<void> {
    try {
        const unexpected = await move(task);
        unexpected.close();
        throw new Error("connected");
    } catch (error) {
        if (!error.message.startsWith(code)) throw move(error);
    }
}

async function fails(task: owned<Task<void>>, code: string): Task<void> {
    try { await move(task); throw new Error("expected socket failure"); }
    catch (error) { if (!error.message.startsWith(code)) throw move(error); }
}

export async function main(): Task<void> {
    const server = createServer(reject);
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const post = events.clone();
    const failed = once(events.value, "error text");
    server.onError(move((error: Error): void => { post.value.emit("error text", error.message); }));
    const location = await server.listen(0, "127.0.0.1");
    const client = await connect(location.port, "127.0.0.1");
    const wake = events.clone();
    client.onClose(move((error: boolean): void => { wake.value.emit("closed", "ready"); }));
    const closed = once(events.value, "closed");
    if ((await move(failed)) !== "accept failed") throw new Error("missing failure");
    if ((await client.read()) !== null) throw new Error("accepted data");
    client.close();
    await move(closed);
    await server.close();

    let options = new ConnectOptions("127.0.0.1", location.port);
    await check(connect(options), "ECONNREFUSED:");
    await check(connect(location.port, "127.0.0.1"), "ECONNREFUSED:");
    await check(connectPath("./absent.sock"), "ENOENT:");
    const first = once(events.value, "closed");
    await fails(client.connect(options), "ECONNREFUSED:");
    await move(first);
    await fails(client.finished(), "ECONNREFUSED:");
    const second = once(events.value, "closed");
    await fails(client.connect(location.port, "127.0.0.1"), "ECONNREFUSED:");
    await move(second);
    const last = once(events.value, "closed");
    await fails(client.connectPath("./absent.sock"), "ENOENT:");
    await move(last);
    await fails(client.finished(), "ENOENT:");
    if (!client.isDestroyed()) throw new Error("failed socket still active");
    client.resetAndDestroy();
    options.localAddress = "bad";
    await check(connect(options), "ERR_INVALID_IP_ADDRESS:");
    await fails(client.connect(options), "ERR_INVALID_IP_ADDRESS:");
    options.localAddress = null;
    options.autoSelectFamilyAttemptTimeout = 0;
    await check(connect(options), "ERR_OUT_OF_RANGE:");
    try { setDefaultAutoSelectFamilyAttemptTimeout(0); throw new Error("accepted zero"); }
    catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error); }
    stdout().write("connection errors ok\n");
}
