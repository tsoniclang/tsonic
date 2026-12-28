import { Connection } from "common:network/connection";
import { Port, configure, NoDelay, KeepAlive } from "common:network/socket";
import { makeRoom } from "../network/context";
import { checkout, store } from "../network/pool";
import { Waiters } from "../streams/wait";
import { NativeAgent, idlePool, globalPool, newAgent, track, untrack, generation } from "./pool";
import type { AgentOptions } from "../http";

const unlimited: uint32 = 4294967295;

export class Manager {
    readonly native: NativeAgent;
    readonly keep: boolean;
    readonly delay: uint32;
    readonly total: uint32;
    readonly limit: uint32;
    readonly changed: Waiters;
    private readonly active: Mutex<string[]>;

    constructor() {
        this.native = globalPool();
        this.keep = true;
        this.delay = 1000;
        this.total = unlimited;
        this.limit = unlimited;
        this.changed = new Waiters();
        this.active = new Mutex<string[]>([]);
    }

    constructor(options: AgentOptions) {
        const order = options.scheduling ?? "lifo";
        if (order !== "lifo" && order !== "fifo") {
            throw new Error("ERR_INVALID_ARG_VALUE: Expected lifo or fifo scheduling");
        }
        const total = options.maxTotalSockets ?? unlimited;
        if (total === 0) throw new Error("ERR_OUT_OF_RANGE: Expected a positive maxTotalSockets");
        const free = options.maxFreeSockets ?? 256;
        const perKey = options.maxSockets ?? unlimited;
        this.native = newAgent(free === 0 ? 256 : free, total, options.timeout ?? 0, order === "lifo");
        this.keep = options.keepAlive ?? false;
        this.delay = options.keepAliveMsecs ?? 1000;
        this.total = total;
        this.limit = perKey === 0 ? unlimited : perKey;
        this.changed = new Waiters();
        this.active = new Mutex<string[]>([]);
    }

    reserve(key: string): uint32 | null {
        using guard = this.active.lock();
        if (guard.value.count >= this.total) return null;
        if (guard.value.count >= this.limit) {
            let count: uint32 = 0;
            for (const entry of guard.value) if (entry === key) count += 1;
            if (count >= this.limit) return null;
        }
        guard.value.add(key);
        return guard.value.count;
    }

    leave(key: string): void {
        {
            using guard = this.active.lock();
            let index: uint32 = 0;
            while (index < guard.value.count) {
                if (guard.value[index] === key) {
                    guard.value.remove(index);
                    break;
                }
                index += 1;
            }
        }
        this.changed.wake();
    }
}

export class Destination {
    readonly host: string;
    readonly port: uint16;
    readonly key: string;

    constructor(host: string, port: uint16) {
        this.host = host;
        this.port = port;
        this.key = `${host.byteCount}:${host}:${port}`;
    }
}

class State {
    current: Connection | null;
    socket: Port | null;
    reserved: boolean;
    released: boolean;
    version: uint64;
    noDelay: boolean;
    keep: boolean;
    delay: uint32;

    constructor(agent: Manager) {
        this.current = null;
        this.socket = null;
        this.reserved = false;
        this.released = false;
        this.version = 0;
        this.noDelay = true;
        this.keep = agent.keep;
        this.delay = agent.delay;
    }
}

export class Lease {
    readonly manager: Shared<Manager>;
    readonly peer: Destination;
    private readonly state: Mutex<State>;

    constructor(manager: owned<Shared<Manager>>, peer: owned<Destination>) {
        this.state = new Mutex<State>(new State(manager.value));
        this.manager = move(manager);
        this.peer = move(peer);
    }

    ensureOpen(): void {
        using guard = this.state.lock();
        if (guard.value.released) throw new Error("ECONNRESET: Request closed");
    }

    delay(enabled: boolean): void {
        using guard = this.state.lock();
        guard.value.noDelay = enabled;
        const socket = guard.value.socket;
        if (socket !== null) configure(socket, new NoDelay(enabled));
    }

    keepAlive(enabled: boolean, delay: uint32): void {
        using guard = this.state.lock();
        guard.value.keep = enabled;
        guard.value.delay = delay;
        const socket = guard.value.socket;
        if (socket !== null) configure(socket, new KeepAlive(enabled, delay));
    }

    begin(count: uint32): Connection | null {
        const native = this.manager.value.native;
        using guard = this.state.lock();
        guard.value.reserved = true;
        guard.value.version = generation(native);
        const pool = idlePool(native);
        const ready = checkout(pool, this.peer.key);
        if (ready === null) makeRoom(pool, count);
        guard.value.current = ready === null ? new Connection() : copy(ready);
        return move(ready);
    }

    current(): Connection {
        using guard = this.state.lock();
        const wire = copy(guard.value.current);
        if (wire === null) throw new Error("ECONNRESET: Request closed");
        return move(wire);
    }

    connected(socket: Port): void {
        const native = this.manager.value.native;
        using guard = this.state.lock();
        if (guard.value.released || generation(native) !== guard.value.version) {
            throw new Error("ECONNRESET: Request closed");
        }
        configure(socket, new NoDelay(guard.value.noDelay));
        configure(socket, new KeepAlive(guard.value.keep, guard.value.delay));
        track(native, socket);
        guard.value.socket = socket;
    }

    end(reuse: boolean, upgrade: boolean): void {
        const native = this.manager.value.native;
        let reserved = false;
        let wire: Connection | null = null;
        let save = false;
        {
            using guard = this.state.lock();
            if (guard.value.released) return;
            guard.value.released = true;
            reserved = guard.value.reserved;
            const socket = replace(guard.value.socket, null);
            if (socket !== null) untrack(native, socket);
            wire = replace(guard.value.current, null);
            save = reuse && this.manager.value.keep && generation(native) === guard.value.version;
        }
        try {
            if (wire !== null && !upgrade) {
                if (save) store(idlePool(native), this.peer.key, wire);
                else wire.abort();
            }
        } finally {
            if (reserved) this.manager.value.leave(this.peer.key);
            else this.manager.value.changed.wake();
        }
    }

    @drop
    release(this: mut<Lease>): void {
        try { this.end(false, false); } catch {}
    }
}

export async function acquire(lease: owned<Shared<Lease>>): Task<Connection> {
    while (true) {
        lease.value.ensureOpen();
        const count = lease.value.manager.value.reserve(lease.value.peer.key);
        if (count === null) {
            await lease.value.manager.value.changed.next();
            continue;
        }
        const available = lease.value.begin(count);
        const wire = lease.value.current();
        if (available === null) {
            await wire.connect(lease.value.peer.host, lease.value.peer.port);
        }
        lease.value.connected(wire.socket());
        return move(wire);
    }
}
