import { next, previous, end, parseUint16, slice, start, startsWith } from "../text";
export interface Address {
    protocol(): string;
    hostname(): string;
    port(): string;
    pathname(): string;
    search(): string;
}

export function requirePlain(scheme: string): void {
    if (scheme === "https:" || scheme === "wss:") {
        throw new Error("ERR_TLS_UNAVAILABLE: TLS is not part of the library");
    }
}
export class Endpoint {
    readonly hostname: string;
    readonly port: uint16;
    readonly target: string;

    constructor(url: Address) {
        const name = url.hostname();
        requirePlain(url.protocol());
        this.hostname = name.startsWith("[")
            ? name.slice(name.next(name.start()) ?? name.end(), name.previous(name.end()) ?? name.start())
            : name;
        this.port = parseUint16(url.port()) ?? uint16(80);
        this.target = url.pathname() + url.search();
    }
}
