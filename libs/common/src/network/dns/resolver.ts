import { Atomic } from "../../atomic";
import { Mutex } from "../../mutex";
import { replace } from "../../ownership";
import { Rc } from "../../rc";
import {
    next,
    contains,
    fromBytes,
    isEmpty,
    parseUint32,
    replaceAll,
    slice,
    split,
    start as textStart,
    startsWith,
    trim,
} from "../../text";
import { executor, slot } from "../../threads";
import { Clone } from "lang:capabilities";

import { readBytes } from "../../fs/handle";
import { Address, literal } from "../address";
import { Waiters } from "../../streams/wait";

class Order {
    readonly value: Mutex<string>;
    constructor() {
        this.value = new Mutex<string>("verbatim");
    }
}

export function defaultOrder(): string {
    const order = slot<Order>(executor, () => new Order());
    let guard = order.value.value.lock();
    return guard.value;
}

export function setOrder(value: string): void {
    if (value !== "ipv4first" && value !== "ipv6first" && value !== "verbatim") {
        throw new Error("ERR_INVALID_ARG_VALUE: The order must be verbatim, ipv4first or ipv6first");
    }
    const order = slot<Order>(executor, () => new Order());
    let guard = order.value.value.lock();
    guard.value = value;
}

function invalid(): Error {
    return new Error("ERR_INVALID_IP_ADDRESS: Invalid DNS server address");
}

function portNumber(text: string): uint16 {
    if (text.isEmpty()) {
        throw invalid();
    }
    for (const c of text) {
        if (c.code < 48 || c.code > 57) {
            throw invalid();
        }
    }
    const port = parseUint32(text);
    if (port === null || port > 65535) {
        throw new Error("ERR_SOCKET_BAD_PORT: Port must be in range 0 to 65535");
    }
    return port === 0 ? 53 : uint16(port);
}

function server(text: string): Address {
    if (text.isEmpty() || text.contains("\x00")) {
        throw invalid();
    }
    let host = text;
    let port: uint16 = 53;
    const bracketed = text.startsWith("[");
    if (bracketed) {
        const parts = text.split("]");
        if (parts.len() !== 2) {
            throw invalid();
        }
        const start = parts[0].next(parts[0].textStart());
        if (start === null) {
            throw invalid();
        }
        host = parts[0].slice(start);
        if (!parts[1].isEmpty()) {
            const suffix = parts[1].split(":");
            if (suffix.len() !== 2 || !suffix[0].isEmpty()) {
                throw invalid();
            }
            port = portNumber(suffix[1]);
        }
    } else {
        const parts = text.split(":");
        if (parts.len() === 2) {
            host = parts[0];
            port = portNumber(parts[1]);
        }
    }
    const address = literal(host, port);
    if (address === null || (bracketed && address.family !== 6)) {
        throw invalid();
    }
    return address;
}

function printed(address: Address): string {
    const name = address.scope === 0 ? address.text : address.text + "%" + `${address.scope}`;
    if (address.port === 53) {
        return name;
    }
    return address.family === 6 ? `[${name}]:${address.port}` : `${name}:${address.port}`;
}

function systemServers(): Address[] {
    const bytes = readBytes("/etc/resolv.conf");
    let result: Address[] = [];
    const text = fromBytes(bytes);
    if (text === null) {
        throw new Error("EINVAL: Invalid resolver configuration encoding");
    }
    for (const line of text.split("\n")) {
        const entry = line.split("#")[0].split(";")[0].replaceAll("\t", " ").trim();
        const fields = entry.split(" ");
        if (fields.len() < 2 || fields[0] !== "nameserver") {
            continue;
        }
        for (let i: uint32 = 1; i < fields.len(); i += 1) {
            if (fields[i].isEmpty()) {
                continue;
            }
            if (!fields[i].contains("\x00")) {
                const address = literal(fields[i], 53);
                if (address !== null) {
                    result.push(address);
                }
            }
            break;
        }
    }
    return move(result);
}

class Group implements Clone {
    readonly changed: Waiters;
    readonly closed: Rc<Atomic<boolean>>;
    constructor() {
        this.changed = new Waiters();
        this.closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    }
}

class Settings {
    servers: Rc<Address[]> | null;
    local4: Address | null;
    local6: Address | null;
    group: Group;

    constructor() {
        this.servers = null;
        this.local4 = null;
        this.local6 = null;
        this.group = new Group();
    }
}

export class Request {
    readonly servers: Rc<Address[]>;
    readonly local4: Address | null;
    readonly local6: Address | null;
    readonly group: Group;
    readonly timeout: uint32;
    readonly tries: uint32;

    constructor(servers: owned<Rc<Address[]>>, settings: Settings, timeout: uint32, tries: uint32) {
        this.servers = move(servers);
        this.local4 = settings.local4;
        this.local6 = settings.local6;
        this.group = settings.group.clone();
        this.timeout = timeout;
        this.tries = tries;
    }
}

export class ResolverState implements Clone {
    private readonly timeout: uint32;
    private readonly tries: uint32;
    private readonly settings: Rc<Mutex<Settings>>;

    constructor(timeout: int32 | null, tries: uint32 | null) {
        const limit = timeout ?? -1;
        const rounds = tries ?? 4;
        if (limit < -1 || rounds === 0 || rounds > 2147483647) {
            throw new Error("ERR_OUT_OF_RANGE: Invalid timeout or tries");
        }
        this.timeout = limit === -1 ? 2000 : uint32(limit);
        this.tries = rounds;
        this.settings = new Rc<Mutex<Settings>>(new Mutex<Settings>(new Settings()));
    }

    setLocalAddress(ipv4: string, ipv6: string | null): void {
        const v4 = literal(ipv4, 0);
        const v6 = literal(ipv6 ?? "::", 0);
        if (v4 === null || v4.family !== 4 || v6 === null || v6.family !== 6) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid local address");
        }
        let guard = this.settings.value.lock();
        guard.value.local4 = v4;
        guard.value.local6 = v6;
    }

    setServers(values: string[]): void {
        let result: Address[] = [];
        for (const value of values) {
            result.push(server(value));
        }
        let guard = this.settings.value.lock();
        guard.value.servers = new Rc<Address[]>(move(result));
    }

    private addresses(): Rc<Address[]> {
        {
            let guard = this.settings.value.lock();
            const servers: borrow<Rc<Address[]> | null> = guard.value.servers;
            if (servers !== null) {
                return servers.clone();
            }
        }
        return new Rc<Address[]>(systemServers());
    }

    getServers(): string[] {
        const list = this.addresses();
        let result: string[] = [];
        for (const address of list.value) {
            result.push(printed(address));
        }
        return move(result);
    }

    begin(): Request {
        const servers = this.addresses();
        if (servers.value.len() === 0) {
            throw new Error("ECONNREFUSED: No configured DNS servers");
        }
        let guard = this.settings.value.lock();
        return new Request(move(servers), guard.value, this.timeout, this.tries);
    }

    private restart(): Group {
        let guard = this.settings.value.lock();
        return replace(guard.value.group, new Group());
    }

    cancel(): void {
        const previous = this.restart();
        previous.closed.value.store(true);
        previous.changed.wake();
    }
}

export function currentResolver(): ResolverState {
    return slot<ResolverState>(executor, () => new ResolverState(null, null)).value.clone();
}
