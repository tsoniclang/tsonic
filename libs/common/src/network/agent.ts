import { wrappingAdd } from "lang:arithmetic";
import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { Rc } from "../rc";
import { executor, slot } from "../threads";
import { Waiters } from "../streams/wait";
import { Pool, checkout, store, makeRoom, clearIdle } from "./pool";
import { Connection } from "./connection";

export const unlimited: uint32 = 4294967295;

class Active {
    readonly id: uint64;
    readonly key: string;
    wire: Connection | null;

    constructor(id: uint64, key: string) {
        this.id = id;
        this.key = key;
        this.wire = null;
    }
}

class Registry {
    next: uint64;
    entries: Active[];

    constructor() {
        this.next = 1;
        this.entries = [];
    }

    find(id: uint64): uint32 {
        for (let i: uint32 = 0; i < this.entries.len(); i += 1) {
            if (this.entries[i].id === id) {
                return i;
            }
        }
        return this.entries.len();
    }

    full(key: string, per: uint32, total: uint32): boolean {
        if (this.entries.len() >= total) {
            return true;
        }
        if (this.entries.len() < per) {
            return false;
        }
        let count: uint32 = 0;
        for (const entry of this.entries) {
            if (entry.key === key) {
                count += 1;
            }
            if (count >= per) {
                return true;
            }
        }
        return false;
    }
}

export class Reservation {
    readonly id: uint64;
    readonly count: uint32;

    constructor(id: uint64, count: uint32) {
        this.id = id;
        this.count = count;
    }
}

export class Manager {
    readonly keep: boolean;
    readonly delay: uint32;
    readonly limit: uint32;
    readonly changed: Waiters;
    private readonly total: uint32;
    private readonly idle: Pool;
    private readonly active: Mutex<Registry>;

    constructor(
        keep: boolean,
        delay: uint32,
        limit: uint32,
        total: uint32,
        free: uint32,
        timeout: uint32,
        newest: boolean,
    ) {
        this.keep = keep;
        this.delay = delay;
        this.limit = limit;
        this.total = total;
        this.idle = new Pool(free, total, timeout, newest, false);
        this.changed = new Waiters();
        this.active = new Mutex<Registry>(new Registry());
    }

    reserve(key: string): Reservation | null {
        let guard = this.active.lock();
        if (guard.value.full(key, this.limit, this.total)) {
            return null;
        }
        const id = guard.value.next;
        if (id === 0) {
            throw new Error("ERR_OUT_OF_RANGE: Agent reservation limit reached");
        }
        guard.value.next = wrappingAdd(guard.value.next, 1);
        guard.value.entries.push(new Active(id, key));
        return new Reservation(id, guard.value.entries.len());
    }

    checkout(key: string, count: uint32): Connection | null {
        const ready = checkout(this.idle, key);
        if (ready === null) {
            makeRoom(this.idle, count);
        }
        return move(ready);
    }

    attach(id: uint64, wire: Connection): boolean {
        let guard = this.active.lock();
        const i = guard.value.find(id);
        if (i === guard.value.entries.len()) {
            return false;
        }
        guard.value.entries[i].wire = wire.clone();
        return true;
    }

    private remove(id: uint64): Active | null {
        let guard = this.active.lock();
        const i = guard.value.find(id);
        if (i === guard.value.entries.len()) {
            return null;
        }
        return guard.value.entries.remove(i);
    }

    private count(): uint32 {
        let guard = this.active.lock();
        return guard.value.entries.len();
    }

    leave(id: uint64, reuse: boolean, upgrade: boolean): void {
        try {
            const entry = this.remove(id);
            if (entry === null || entry.wire === null || upgrade) {
                return;
            }
            if (reuse && this.keep) {
                makeRoom(this.idle, this.count() + 1);
                store(this.idle, entry.key, entry.wire);
            } else {
                entry.wire.abort();
            }
        } finally {
            this.changed.wake();
        }
    }

    private drain(): Active[] {
        let guard = this.active.lock();
        return replace(guard.value.entries, []);
    }

    destroy(): void {
        const pending = this.drain();
        let failure: Error | null = null;
        try {
            clearIdle(this.idle);
        } catch (error) {
            failure = move(error);
        }
        for (const entry of pending) {
            if (entry.wire === null) {
                continue;
            }
            try {
                entry.wire.abort();
            } catch (error) {
                if (failure === null) {
                    failure = move(error);
                }
            }
        }
        this.changed.wake();
        if (failure !== null) {
            throw move(failure);
        }
    }
}

export function defaultManager(): Rc<Manager> {
    return slot<Manager>(executor, () => new Manager(true, 1000, unlimited, unlimited, 256, 5000, true));
}
