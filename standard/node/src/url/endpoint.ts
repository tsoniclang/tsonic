import type { URL } from "../url";

// Callers select the allowed schemes before constructing an endpoint.
export class Endpoint {
    readonly hostname: string;
    readonly port: uint16;
    readonly target: string;
    readonly secure: boolean;

    constructor(url: URL) {
        const name = url.hostname();
        const scheme = url.protocol();
        const secure = scheme === "https:" || scheme === "wss:";
        this.hostname = name.startsWith("[")
            ? name.slice(name.start.next() ?? name.end, name.end.previous() ?? name.start)
            : name;
        this.port = uint16.parse(url.port()) ?? (secure ? uint16(443) : uint16(80));
        this.target = url.pathname() + url.search();
        this.secure = secure;
    }
}
