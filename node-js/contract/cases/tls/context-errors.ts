import { createServer, ServerOptions, createSecureContext, SecureContextOptions } from "node:tls";
import { stdout } from "node:process";

export function main(): void {
    let message: string = "";
    try { createServer(new ServerOptions("bad", "bad")); } catch (error) { message = error.message; }
    if (!message.startsWith("ERR_OSSL_PEM_NO_START_LINE:")) { throw new Error("expected ERR_OSSL_PEM_NO_START_LINE"); }

    let protocolOptions = new SecureContextOptions();
    protocolOptions.secureProtocol = "invalid";
    message = "";
    try { createSecureContext(protocolOptions); } catch (error) { message = error.message; }
    if (!message.startsWith("ERR_TLS_INVALID_PROTOCOL_METHOD:")) { throw new Error("expected ERR_TLS_INVALID_PROTOCOL_METHOD"); }

    let textOptions = new SecureContextOptions();
    textOptions.passphrase = "wrong";
    textOptions.pfx = "bad";
    message = "";
    try { createSecureContext(textOptions); } catch (error) { message = error.message; }
    if (!message.contains("not enough data")) { throw new Error("expected text pfx failure"); }

    const bytes: uint8[] = [1, 2];
    let bytesOptions = new SecureContextOptions();
    bytesOptions.passphrase = "wrong";
    bytesOptions.pfx = move(bytes);
    message = "";
    try { createSecureContext(bytesOptions); } catch (error) { message = error.message; }
    if (!message.contains("not enough data")) { throw new Error("expected bytes pfx failure"); }

    stdout().write("context-errors ok\n");
}
