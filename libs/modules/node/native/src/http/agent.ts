import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { byteCount } from "common:text";
import { drop } from "lang:classes";

import { Connection } from "common:network/connection";
import { Port, configure, NoDelay, KeepAlive } from "common:network/socket";
import { Manager } from "common:network/agent";

export class Destination {
    readonly host: string;
    readonly port: uint16;
    readonly key: string;

    constructor(host: string, port: uint16) {
        this.host = host;
        this.port = port;
        this.key = `${host.byteCount()}:${host}:${port}`;
    }
}

class State {
    socket: Port | null;
    reservation: uint64;
    released: boolean;
    noDelay: boolean;
    keep: boolean;
    delay: uint32;

    constructor(agent: Manager) {
        this.socket = null;
        this.reservation = 0;
        this.released = false;
        this.noDelay = true;
        this.keep = agent.keep;
        this.delay = agent.delay;
    }
}

export class Lease {
    readonly manager: Rc<Manager>;
    readonly peer: Destination;
    private readonly state: Mutex<State>;

    constructor(manager: owned<Rc<Manager>>, peer: owned<Destination>) {
        this.state = new Mutex<State>(new State(manager.value));
        this.manager = move(manager);
        this.peer = move(peer);
    }

    ensureOpen(): void {
        let guard = this.state.lock();
        if (guard.value.released) {
            throw new Error("ECONNRESET: Request closed");
        }
    }

    delay(enabled: boolean): void {
        let guard = this.state.lock();
        guard.value.noDelay = enabled;
        const socket = guard.value.socket;
        if (socket !== null) {
            configure(socket, new NoDelay(enabled));
        }
    }

    keepAlive(enabled: boolean, delay: uint32): void {
        let guard = this.state.lock();
        guard.value.keep = enabled;
        guard.value.delay = delay;
        const socket = guard.value.socket;
        if (socket !== null) {
            configure(socket, new KeepAlive(enabled, delay));
        }
    }

    begin(id: uint64): boolean {
        let guard = this.state.lock();
        if (guard.value.released) {
            return false;
        }
        guard.value.reservation = id;
        return true;
    }

    connected(socket: Port): void {
        let guard = this.state.lock();
        if (guard.value.released) {
            throw new Error("ECONNRESET: Request closed");
        }
        configure(socket, new NoDelay(guard.value.noDelay));
        configure(socket, new KeepAlive(guard.value.keep, guard.value.delay));
        guard.value.socket = socket;
    }

    end(reuse: boolean, upgrade: boolean): void {
        let id: uint64 = 0;
        {
            let guard = this.state.lock();
            if (guard.value.released) {
                return;
            }
            guard.value.released = true;
            guard.value.socket = null;
            id = guard.value.reservation;
        }
        if (id !== 0) {
            this.manager.value.leave(id, reuse, upgrade);
        } else {
            this.manager.value.changed.wake();
        }
    }

    @drop
    release(this: mut<Lease>): void {
        try {
            this.end(false, false);
        } catch {}
    }
}

export async function acquire(lease: owned<Rc<Lease>>): Task<Connection> {
    const manager = lease.value.manager.clone();
    const key = lease.value.peer.key;
    while (true) {
        lease.value.ensureOpen();
        const place = manager.value.reserve(key);
        if (place === null) {
            await manager.value.changed.next();
            continue;
        }
        if (!lease.value.begin(place.id)) {
            manager.value.leave(place.id, false, false);
            throw new Error("ECONNRESET: Request closed");
        }
        let success = false;
        try {
            const ready = manager.value.checkout(key, place.count);
            const opening = ready === null;
            const wire = move(ready) ?? new Connection();
            if (!manager.value.attach(place.id, wire)) {
                wire.abort();
                throw new Error("ECONNRESET: Agent destroyed");
            }
            if (opening) {
                await wire.connect(lease.value.peer.host, lease.value.peer.port);
            }
            lease.value.connected(wire.socket());
            success = true;
            return move(wire);
        } finally {
            if (!success) {
                lease.value.end(false, false);
            }
        }
    }
}
