import { createServer, connect, ConnectOptions, ServerOptions, TLSSocket } from "node:tls";
import { EventEmitter, once } from "node:events";
import { readFileSync } from "node:fs";
import { stdout } from "node:process";

async function idle(socket: owned<TLSSocket>): Task<void> {
    await socket.read();
    await socket.end();
}

export async function main(): Task<void> {
    const key = readFileSync("loopback.key", "utf8");
    const cert = readFileSync("loopback.crt", "utf8");
    const server = createServer(new ServerOptions(key, cert));
    const address = await server.listen(0, "127.0.0.1");
    let options = new ConnectOptions("127.0.0.1", address.port);
    options.servername = "localhost";
    options.ca = cert;
    const events = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const serverError = copy(events);
    const watcher = server.onError(move((error: Error): void => { serverError.value.emit("server", error.message); }));
    const reject = server.onSecureConnection(async (socket: owned<TLSSocket>): Task<void> => {
        throw new Error("secure callback");
    });
    const failure = once(events.value, "server");
    const rejected = await connect(options);
    if ((await move(failure)) !== "secure callback") throw new Error("wrong connection failure");
    if ((await rejected.read()) !== null) throw new Error("unexpected server data");
    rejected.close();
    reject.close();
    const accept = server.onSecureConnection(idle);
    const client = await connect(options);
    const fault = copy(events);
    const link = client.onError(move((error: Error): void => { fault.value.emit("client", error.message); }));
    const alarm = client.onTimeout(async (): Task<void> => { throw new Error("tls timeout"); });
    const message = once(events.value, "client");
    client.setTimeout(30);
    if ((await move(message)) !== "tls timeout") throw new Error("wrong timeout failure");
    client.close();
    link.close();
    alarm.close();
    const end = await connect(options);
    await end.end();
    if ((await end.read()) !== null) throw new Error("unexpected end data");
    end.close();
    accept.close();
    watcher.close();
    await server.close();
    stdout().write("secure callback and timeout\n");
}
