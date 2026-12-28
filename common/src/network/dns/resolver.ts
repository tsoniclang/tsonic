import { Copyable } from "lang:capabilities";
import { Mutex, Atomic } from "lang:threads";
import { slot, executor } from "platform:loop";
import { readBytes } from "../../fs/handle";
import { Address, literal } from "../address";
import { Waiters } from "../../streams/wait";

class Order {
    readonly value: Mutex<string>;
    constructor() { this.value = new Mutex<string>("verbatim"); }
}

export function defaultOrder(): string {
    const order = slot<Order>(executor, () => new Order());
    using guard = order.value.value.lock();
    return guard.value;
}

export function setOrder(value: string): void {
    if (value !== "ipv4first" && value !== "ipv6first" && value !== "verbatim") {
        throw new Error("ERR_INVALID_ARG_VALUE: The order must be verbatim, ipv4first or ipv6first");
    }
    const order = slot<Order>(executor, () => new Order());
    using guard = order.value.value.lock();
    guard.value = value;
}

function invalid(): Error {
    return new Error("ERR_INVALID_IP_ADDRESS: Invalid DNS server address");
}

function portNumber(text: string): uint16 {
    if (text.isEmpty) throw invalid();
    for (const c of text) if (c.code < 48 || c.code > 57) throw invalid();
    const port = uint32.parse(text);
    if (port === null || port > 65535) throw new Error("ERR_SOCKET_BAD_PORT: Port must be in range 0 to 65535");
    return port === 0 ? 53 : uint16(port);
}

function server(text: string): Address {
    if (text.isEmpty || text.contains("\x00")) throw invalid();
    let host = text;
    let port: uint16 = 53;
    const bracketed = text.startsWith("[");
    if (bracketed) {
        const parts = text.split("]");
        if (parts.count !== 2) throw invalid();
        const start = parts[0].start.next();
        if (start === null) throw invalid();
        host = parts[0].slice(start);
        if (!parts[1].isEmpty) {
            const suffix = parts[1].split(":");
            if (suffix.count !== 2 || !suffix[0].isEmpty) throw invalid();
            port = portNumber(suffix[1]);
        }
    } else {
        const parts = text.split(":");
        if (parts.count === 2) {
            host = parts[0];
            port = portNumber(parts[1]);
        }
    }
    const address = literal(host, port);
    if (address === null || (bracketed && address.family !== 6)) throw invalid();
    return address;
}

function printed(address: Address): string {
    const name = address.scope === 0 ? address.text : address.text + "%" + `${address.scope}`;
    if (address.port === 53) return name;
    return address.family === 6 ? `[${name}]:${address.port}` : `${name}:${address.port}`;
}

function systemServers(): Address[] {
    const bytes = readBytes("/etc/resolv.conf");
    let result: Address[] = [];
    const text = string.fromBytes(bytes);
    if (text === null) throw new Error("EINVAL: Invalid resolver configuration encoding");
    for (const line of text.split("\n")) {
        const entry = line.split("#")[0].split(";")[0].replaceAll("\t", " ").trim();
        const fields = entry.split(" ");
        if (fields.count < 2 || fields[0] !== "nameserver") continue;
        for (let i: uint32 = 1; i < fields.count; i += 1) {
            if (fields[i].isEmpty) continue;
            if (!fields[i].contains("\x00")) {
                const address = literal(fields[i], 53);
                if (address !== null) result.add(address);
            }
            break;
        }
    }
    return move(result);
}

class Group implements Copyable {
    readonly changed: Waiters;
    readonly closed: Shared<Atomic<boolean>>;
    constructor() {
        this.changed = new Waiters();
        this.closed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    }
}

class Settings {
    servers: Shared<Address[]> | null;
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
    readonly servers: Shared<Address[]>;
    readonly local4: Address | null;
    readonly local6: Address | null;
    readonly group: Group;
    readonly timeout: uint32;
    readonly tries: uint32;

    constructor(servers: owned<Shared<Address[]>>, settings: Settings, timeout: uint32, tries: uint32) {
        this.servers = move(servers);
        this.local4 = settings.local4;
        this.local6 = settings.local6;
        this.group = copy(settings.group);
        this.timeout = timeout;
        this.tries = tries;
    }
}

export class ResolverState implements Copyable {
    private readonly timeout: uint32;
    private readonly tries: uint32;
    private readonly settings: Shared<Mutex<Settings>>;

    constructor(timeout: int32 | null, tries: uint32 | null) {
        const limit = timeout ?? -1;
        const rounds = tries ?? 4;
        if (limit < -1 || rounds === 0 || rounds > 2147483647) {
            throw new Error("ERR_OUT_OF_RANGE: Invalid timeout or tries");
        }
        this.timeout = limit === -1 ? 2000 : uint32(limit);
        this.tries = rounds;
        this.settings = new Shared<Mutex<Settings>>(new Mutex<Settings>(new Settings()));
    }

    setLocalAddress(ipv4: string, ipv6: string | null): void {
        const v4 = literal(ipv4, 0);
        const v6 = literal(ipv6 ?? "::", 0);
        if (v4 === null || v4.family !== 4 || v6 === null || v6.family !== 6) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid local address");
        }
        using guard = this.settings.value.lock();
        guard.value.local4 = v4;
        guard.value.local6 = v6;
    }

    setServers(values: string[]): void {
        let result: Address[] = [];
        for (const value of values) result.add(server(value));
        using guard = this.settings.value.lock();
        guard.value.servers = new Shared<Address[]>(move(result));
    }

    private addresses(): Shared<Address[]> {
        {
            using guard = this.settings.value.lock();
            if (guard.value.servers !== null) return copy(guard.value.servers);
        }
        return new Shared<Address[]>(systemServers());
    }

    getServers(): string[] {
        const list = this.addresses();
        let result: string[] = [];
        for (const address of list.value) result.add(printed(address));
        return move(result);
    }

    begin(): Request {
        const servers = this.addresses();
        if (servers.value.count === 0) throw new Error("ECONNREFUSED: No configured DNS servers");
        using guard = this.settings.value.lock();
        return new Request(move(servers), guard.value, this.timeout, this.tries);
    }

    private restart(): Group {
        using guard = this.settings.value.lock();
        return replace(guard.value.group, new Group());
    }

    cancel(): void {
        const previous = this.restart();
        previous.closed.value.store(true);
        previous.changed.wake();
    }
}

export function currentResolver(): ResolverState {
    return copy(slot<ResolverState>(executor, () => new ResolverState(null, null)).value);
}
