import { connect, createServer, ConnectOptions, ServerOptions, TLSSocket } from "node:tls";
import { stdout } from "node:process";
import { readFileSync } from "node:fs";

async function sendTail(socket: owned<TLSSocket>): Task<void> {
    if (socket.getPeerCertificate() !== null) throw new Error("unexpected client certificate");
    const bytes: uint8[] = [0x61, 0xe2];
    await socket.end(move(bytes));
}

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    const server = createServer(new ServerOptions(key, cert), sendTail);
    const addr = await server.listen(0);
    let options = new ConnectOptions("127.0.0.1", addr.port);
    options.servername = "localhost";
    options.ca = cert;
    const socket = await connect(options);
    try {
        const peer = socket.getPeerCertificate();
        if (peer === null || !peer.subjectAltName.isEmpty) throw new Error("unexpected alternative name");
        let text = "";
        while (true) {
            const piece = await socket.readText();
            if (piece === null) break;
            text = text + piece;
        }
        if (text !== "a�") throw new Error("incomplete utf8");
        const next = await socket.readText();
        if (next !== null) throw new Error("expected eof");
    } finally {
        socket.close();
    }
    await server.close();
    stdout().write("tls-tail ok\n");
}
