import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { Rc, Weak } from "../rc";
import { executor, slot } from "../threads";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";

import { now } from "platform:clock";

import { start } from "../timers/wait";
import { Port, closeSocket, retireSocket, socketIdle } from "./socket";
import { Connection } from "./connection";

const nanos: int64 = 1_000_000;

class Entry {
    readonly key: string;
    readonly since: int64;
    socket: Port | null;

    constructor(key: string, since: int64, socket: Port) {
        this.key = key;
        this.since = since;
        this.socket = socket;
    }

    @drop
    release(this: mut<Entry>): void {
        retireSocket(replace(this.socket, null));
    }
}

class Entries {
    readonly per: uint32;
    readonly total: uint32;
    readonly lifetime: int64;
    readonly newest: boolean;
    readonly evict: boolean;
    armed: boolean;
    items: Entry[];

    constructor(per: uint32, total: uint32, timeout: uint32, newest: boolean, evict: boolean) {
        this.per = per;
        this.total = total;
        this.lifetime = int64(timeout) * nanos;
        this.newest = newest;
        this.evict = evict;
        this.armed = false;
        this.items = [];
    }

    expire(this: mut<Entries>, time: int64, retired: mut<Entry[]>): void {
        if (this.lifetime === 0) {
            return;
        }
        while (this.items.len() !== 0 && time - this.items[0].since >= this.lifetime) {
            retired.push(this.items.remove(0));
        }
    }

    take(this: mut<Entries>, key: string): Entry | null {
        let index: uint32 = 0;
        while (index < this.items.len()) {
            const at = this.newest ? this.items.len() - 1 - index : index;
            if (this.items[at].key === key) {
                return this.items.remove(at);
            }
            index += 1;
        }
        return null;
    }

    admit(this: mut<Entries>, key: string, retired: mut<Entry[]>): boolean {
        if (this.per === 0 || this.total === 0) {
            return false;
        }
        let index = this.items.len();
        let count: uint32 = 0;
        while (index > 0) {
            index -= 1;
            if (this.items[index].key !== key) {
                continue;
            }
            count += 1;
            if (count === this.per) {
                if (!this.evict) {
                    return false;
                }
                retired.push(this.items.remove(index));
                break;
            }
        }
        if (this.items.len() < this.total) {
            return true;
        }
        if (!this.evict) {
            return false;
        }
        retired.push(this.items.remove(0));
        return true;
    }
}

type Owner = Rc<Mutex<Entries>>;

function next(owner: Weak<Mutex<Entries>>): uint32 | null {
    const live = owner.upgrade();
    if (live === null) {
        return null;
    }
    const time = now(false);
    let retired: Entry[] = [];
    let guard = live.value.lock();
    guard.value.expire(time, retired);
    if (guard.value.items.len() === 0) {
        guard.value.armed = false;
        return null;
    }
    const remaining = guard.value.lifetime - (time - guard.value.items[0].since);
    return uint32((remaining + nanos - 1) / nanos);
}

function discard(owner: Owner, failed: boolean): void {
    let retired: Entry[] = [];
    let guard = owner.value.lock();
    if (failed) {
        guard.value.armed = false;
    }
    retired = replace(guard.value.items, []);
}

async function expire(owner: owned<Weak<Mutex<Entries>>>): Task<void> {
    try {
        while (true) {
            const delay = next(owner);
            if (delay === null) {
                return;
            }
            await start(delay, false);
        }
    } catch (error) {
        const live = owner.upgrade();
        if (live !== null) {
            discard(live, true);
        }
        throw move(error);
    }
}

export class Pool implements Clone {
    private readonly owner: Owner;

    constructor(per: uint32, total: uint32, timeout: uint32, newest: boolean, evict: boolean) {
        const entries = new Entries(per, total, timeout, newest, evict);
        this.owner = new Rc<Mutex<Entries>>(new Mutex<Entries>(move(entries)));
    }

    take(key: string): Entry | null {
        const time = now(false);
        let retired: Entry[] = [];
        let guard = this.owner.value.lock();
        guard.value.expire(time, retired);
        return guard.value.take(key);
    }

    save(key: string, socket: Port): void {
        let stored = false;
        let arm = false;
        let retired: Entry[] = [];
        try {
            const time = now(false);
            let guard = this.owner.value.lock();
            guard.value.expire(time, retired);
            if (!guard.value.admit(key, retired)) {
                return;
            }
            guard.value.items.push(new Entry(key, time, socket));
            stored = true;
            arm = guard.value.lifetime !== 0 && !guard.value.armed;
            if (arm) {
                guard.value.armed = true;
            }
        } finally {
            if (!stored) {
                closeSocket(socket);
            }
        }
        if (arm) {
            expire(this.owner.downgrade());
        }
    }

    clear(): void {
        discard(this.owner, false);
    }

    reserve(active: uint32): void {
        let retired: Entry[] = [];
        let guard = this.owner.value.lock();
        const limit = guard.value.total;
        const free: uint32 = active >= limit ? 0 : limit - active;
        while (guard.value.items.len() > free) {
            retired.push(guard.value.items.remove(0));
        }
    }
}

export function makeRoom(pool: Pool, active: uint32): void {
    pool.reserve(active);
}
export function clearIdle(pool: Pool): void {
    pool.clear();
}

export function checkout(pool: Pool, key: string): Connection | null {
    while (true) {
        let entry = pool.take(key);
        if (entry === null) {
            return null;
        }
        const socket = entry.socket;
        if (socket === null || !socketIdle(socket)) {
            continue;
        }
        const connection = Connection.restore(socket);
        entry.socket = null;
        return move(connection);
    }
}

export function store(pool: Pool, key: string, connection: Connection): void {
    const socket = connection.detach();
    if (socket !== null) {
        pool.save(key, socket);
    }
}

class Fetch {
    readonly pool: Pool;
    constructor() {
        this.pool = new Pool(8, 64, 4000, true, true);
    }
}

export function fetchPool(): Pool {
    return slot<Fetch>(executor, () => new Fetch()).value.pool.clone();
}
