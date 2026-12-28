import { createSecureContext, SecureContextOptions } from "node:tls";
import { stdout } from "node:process";

export function main(): void {
    let options = new SecureContextOptions();
    options.ciphers = "TLS_AES_128_GCM_SHA256:TLS_UNKNOWN:DEFAULT:unknown";
    const valid = createSecureContext(options);
    stdout().write("mixed lists ok\n");
}
