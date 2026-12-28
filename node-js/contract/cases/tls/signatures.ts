import { connect, createServer, createSecureContext, SecureContextOptions, SecureContext, ServerOptions, ConnectOptions } from "node:tls";
import { readFileSync } from "node:fs";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    let identity = new SecureContextOptions();
    identity.key = key;
    identity.cert = cert;
    identity.sigalgs = "rsa_pss_rsae_sha256:rsa_pkcs1_sha256:ecdsa_secp256r1_sha256";
    const context = createSecureContext(identity);
    const selected = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const called = copy(selected);
    let config = new ServerOptions(key, cert);
    config.sniCallback = move((name: string): SecureContext | null => {
        called.value.store(name === "localhost");
        return context;
    });
    const server = createServer(move(config));
    const addr = await server.listen(0, "127.0.0.1");
    let options = new ConnectOptions("127.0.0.1", addr.port);
    options.servername = "localhost";
    options.ca = cert;
    const client = await connect(options);
    try {
        if (!selected.value.load() || !(client.authorized() ?? false)) throw new Error("context selection");
    } finally {
        client.close();
    }
    await server.close();
    stdout().write("signatures ok\n");
}
