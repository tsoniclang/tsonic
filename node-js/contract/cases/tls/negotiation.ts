import { connect, createSecureContext, SecureContextOptions, createServer, ConnectOptions, ServerOptions, TLSSocket } from "node:tls";
import { readFileSync } from "node:fs";
import { stdout } from "node:process";

async function echo(socket: owned<TLSSocket>): Task<void> {
    const bytes = await socket.read();
    if (bytes === null) throw new Error("missing request");
    await socket.end(move(bytes));
}

function cipherLists(): void {
    let options = new SecureContextOptions();
    options.ciphers = "TLS_AES_128_GCM_SHA256";
    options.maxVersion = "TLSv1.2";
    const empty = createSecureContext(options);
    options.maxVersion = null;
    for (const names of ["TLS_UNKNOWN:DEFAULT", "TLS_AES_128_GCM_SHA256:unknown", ":"]) {
        options.ciphers = names;
        try {
            createSecureContext(options);
            throw new Error("unmatched cipher group accepted");
        } catch (error) {
            const code = names === ":" ? "ERR_INVALID_ARG_VALUE:" : "ERR_SSL_NO_CIPHER_MATCH:";
            if (!error.message.startsWith(code)) throw move(error);
        }
    }
}

function contexts(): void {
    const defaults = createSecureContext(new SecureContextOptions());
    const empty = createServer(new ServerOptions());
    if (empty.address() !== null) throw new Error("unexpected address");
    let options = new SecureContextOptions();
    options.minVersion = "TLSv1";
    options.maxVersion = "TLSv1.1";
    const versions = createSecureContext(options);
    options.minVersion = "other";
    try { createSecureContext(options); throw new Error("invalid TLS version"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); }
}

export async function main(): Task<void> {
    contexts();
    cipherLists();
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    let config = new ServerOptions(key, cert);
    config.requestCert = false;
    config.rejectUnauthorized = true;
    config.alpnProtocols = ["unit"];
    config.minVersion = "TLSv1.2";
    config.maxVersion = "TLSv1.3";
    config.ciphers = "DEFAULT";
    config.ecdhCurve = "auto";
    const server = createServer(move(config), echo);
    const addr = await server.listen(0, "127.0.0.1");
    let options = new ConnectOptions("127.0.0.1", addr.port);
    options.ca = cert;
    options.servername = "localhost";
    options.rejectUnauthorized = true;
    options.minVersion = "TLSv1.3";
    options.maxVersion = "TLSv1.3";
    options.alpnProtocols = ["unit"];
    options.ciphers = "TLS_AES_128_GCM_SHA256";
    const client = await connect(options);
    try {
        const auth = client.authorized();
        const protocol = client.getAlpnProtocol();
        if (auth === null || !auth) throw new Error("authentication");
        if (protocol === null || protocol !== "unit") throw new Error("alpn");
        if ((client.getProtocol() ?? "") !== "TLSv1.3") throw new Error("version");
        if ((client.getCipherName() ?? "") !== "TLS_AES_128_GCM_SHA256") throw new Error("suite");
        await client.write("hi");
        const reply = await client.read();
        if (reply === null || reply.count !== 2 || reply[0] !== 104 || reply[1] !== 105) throw new Error("echo");
    } finally {
        client.close();
    }
    await server.close();
    stdout().write("secure-options ok\n");
}
