import { SecureContext, ServerOptions, createServer } from "node:tls";
import { stdout } from "node:process";

class Trace {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }

    touch(): void {}

    @drop
    release(this: mut<Trace>): void {
        try { stdout().write(this.label + "\n"); } catch {}
    }
}

export function main(): void {
    const sni = new Trace("sni");
    const alpn = new Trace("alpn");
    let config = new ServerOptions();
    config.sniCallback = move((name: string): SecureContext | null => {
        sni.touch();
        return null;
    });
    config.alpnCallback = move((name: string, protocols: string[]): string | null => {
        alpn.touch();
        return null;
    });
    {
        const server = createServer(move(config));
        stdout().write("created\n");
    }
    stdout().write("done\n");
}
