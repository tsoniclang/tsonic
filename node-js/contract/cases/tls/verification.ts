import { connect, createServer, ServerOptions, ConnectOptions } from "node:tls";
import { stdout } from "node:process";
import { readFileSync } from "node:fs";

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    const server = createServer(new ServerOptions(key, cert));
    let invalid = new ConnectOptions("127.0.0.1", 1);
    invalid.port = 65536;
    let rejected: uint32 = 0;
    const listen = server.listen(65536);
    try { await move(listen); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    const open = connect(65536, "127.0.0.1");
    try { await move(open); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    const configured = connect(invalid);
    try { await move(configured); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    if (rejected !== 3) throw new Error("expected validation at await");
    const malformed = new ServerOptions("bad", "bad");
    try { server.setSecureContext(malformed); throw new Error("invalid replacement"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_PEM_NO_START_LINE:")) throw move(error); }
    let wrong = new ConnectOptions("127.0.0.1", 1);
    wrong.key = "bad";
    wrong.cert = "bad";
    const attempt = connect(wrong);
    try { await move(attempt); throw new Error("malformed context"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_PEM_NO_START_LINE:")) throw move(error); }
    const addr = await server.listen(0, "127.0.0.1");
    let options = new ConnectOptions("127.0.0.1", addr.port);
    options.servername = "localhost";
    try {
        const unexpected = await connect(options);
        unexpected.close();
    } catch (error) {
        stdout().write("untrusted\n");
    }
    for (const host of ["localhost", "127.0.0.1"]) {
        const attemptDefault = connect(addr.port, host);
        try {
            const connected = await move(attemptDefault);
            connected.close();
            throw new Error("accepted untrusted certificate");
        } catch (error) {
            if (!error.message.startsWith("DEPTH_ZERO_SELF_SIGNED_CERT:")) throw move(error);
        }
    }
    options.ca = cert;
    options.servername = "wrong.example";
    try {
        const unexpected = await connect(options);
        unexpected.close();
    } catch (error) {
        if (error.message.startsWith("ERR_TLS_CERT_ALTNAME_INVALID")) stdout().write("name\n");
    }
    await server.close();
}
