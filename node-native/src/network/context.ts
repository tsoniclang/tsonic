import { literal } from "./address";

export declare class NativeContext implements ImplicitlyCopyable {
    private constructor();
}

export declare function tlsContext(
    server: boolean, request: boolean, strict: boolean, minimum: int32, maximum: int32
): NativeContext;
export declare function contextSystem(context: NativeContext): void;
export declare function contextAlpn(context: NativeContext, names: owned<uint8[]>): void;
export declare function contextCertificates(context: NativeContext, text: string, authority: boolean): void;
export declare function contextKey(context: NativeContext, text: string, passphrase: string): void;
export declare function contextPfx(context: NativeContext, data: Slice<uint8>, passphrase: string): void;
export declare function contextAlgorithms(
    context: NativeContext, ciphers: string, suites: string, sigalgs: string, groups: string
): void;
export declare function contextTickets(context: NativeContext): uint8[];
export declare function setContextTickets(context: NativeContext, bytes: Slice<uint8>): void;

export function encodeProtocols(protocols: string[]): uint8[] {
    let result: uint8[] = [];
    for (const name of protocols) {
        if (name.isEmpty || name.byteCount > 255) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid ALPN protocol");
        }
        result.add(uint8(name.byteCount));
        for (const byte of name.toBytes()) result.add(byte);
    }
    return move(result);
}

export function decodeProtocols(input: uint8[]): string[] {
    let result: string[] = [];
    let offset: uint32 = 0;
    while (offset < input.count) {
        const size = uint32(input[offset]);
        offset += 1;
        if (size === 0 || size > input.count - offset) throw new Error("ERR_TLS_PROTOCOL: Invalid ALPN list");
        const protocol = string.fromBytes(input.slice(offset, offset + size));
        if (protocol === null) throw new Error("ERR_TLS_PROTOCOL: Invalid protocol name");
        result.add(protocol);
        offset += size;
    }
    return move(result);
}

export class Selection implements Copyable {
    readonly context: NativeContext;
    readonly protocol: string | null;

    constructor(context: NativeContext, protocol: string | null) {
        this.context = context;
        this.protocol = protocol;
    }
}

export interface Selector {
    select(name: string, offered: string[]): Task<Selection>;
}

export class TlsOptions implements Copyable {
    readonly context: NativeContext;
    readonly identity: string;
    readonly sni: string;
    readonly selector: Shared<Selector> | null;

    constructor(host: string) {
        this.context = tlsContext(false, false, true, 0x303, 0x304);
        contextSystem(this.context);
        this.identity = host;
        this.sni = literal(host, 0) === null ? host : "";
        this.selector = null;
    }

    constructor(context: NativeContext, identity: string, sni: string, selector: Shared<Selector> | null) {
        this.context = context;
        this.identity = identity;
        this.sni = sni.isEmpty || literal(sni, 0) === null ? sni : "";
        this.selector = copy(selector);
    }
}
