import { createServer, ServerOptions } from "node:https";
import { connect, ConnectOptions, TLSSocket } from "node:tls";
import { EventEmitter, once } from "node:events";
import { readFileSync } from "node:fs";
import { stdout } from "node:process";

function rejectCall(socket: owned<TLSSocket>): Task<void> {
    throw new Error("https secure callback");
}

async function run(synchronous: boolean): Task<void> {
    const key = readFileSync("loopback.key", "utf8");
    const cert = readFileSync("loopback.crt", "utf8");
    const server = createServer(new ServerOptions(key, cert));
    const posted = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const failure = once(posted.value, "failure");
    const notify = copy(posted);
    const watcher = server.onError(move((error: Error): void => { notify.value.emit("failure", error.message); }));
    const reject = synchronous ? server.onSecureConnection(rejectCall)
        : server.onSecureConnection(async (socket: owned<TLSSocket>): Task<void> => {
            throw new Error("https secure callback");
        });
    const address = await server.listen(0, "127.0.0.1");
    let options = new ConnectOptions("127.0.0.1", address.port);
    options.servername = "localhost";
    options.ca = cert;
    const client = await connect(options);
    if ((await move(failure)) !== "https secure callback") throw new Error("wrong connection failure");
    if ((await client.read()) !== null) throw new Error("socket remained open");
    client.close();
    reject.close();
    watcher.close();
    await server.close();
}

export async function main(): Task<void> {
    await run(false);
    await run(true);
    stdout().write("https callback\n");
}
