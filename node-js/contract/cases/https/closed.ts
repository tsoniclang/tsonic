import { createServer, ServerOptions } from "node:https";
import { createServer as tlsServer, ServerOptions as TlsOptions } from "node:tls";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const secure = tlsServer(new TlsOptions());
    await secure.closed();
    await secure.listen(0, "127.0.0.1");
    const finished = secure.closed();
    const also = secure.closed();
    await secure.close();
    await move(finished);
    await move(also);
    await secure.closed();

    const http = createServer(new ServerOptions());
    await http.closed();
    await http.listen(0, "127.0.0.1");
    const closed = http.closed();
    const second = http.closed();
    await http.close();
    await move(second);
    await move(closed);
    await http.closed();
    stdout().write("closed\n");
}
