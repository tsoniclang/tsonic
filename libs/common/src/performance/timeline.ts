import { Atomic } from "../atomic";
import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { Rc, Weak } from "../rc";
import { executor, slot } from "../threads";
import { Copy } from "lang:capabilities";
import { drop } from "lang:classes";

import { timeoutWait } from "../timers";
import { background, uncaught } from "../tasks";

export class Entry implements Copy {
    readonly name: string;
    readonly kind: string;
    readonly start: float64;
    readonly duration: float64;
    readonly detail: string | null;

    constructor(name: string, kind: string, start: float64, duration: float64, detail: string | null) {
        this.name = name;
        this.kind = kind;
        this.start = start;
        this.duration = duration;
        this.detail = detail;
    }
}

function select(rows: Slice<Entry>, kind: string | null, name: string | null): Entry[] {
    let result: Entry[] = [];
    for (const row of rows) {
        if (kind !== null && row.kind !== kind) {
            continue;
        }
        if (name !== null && row.name !== name) {
            continue;
        }
        let at = result.len();
        while (at > 0 && result[at - 1].start > row.start) {
            at -= 1;
        }
        result.insert(at, row);
    }
    return move(result);
}

type Callback = (rows: owned<Entry[]>) => void;

class Listener {
    readonly call: origins<Callback, callback>;
    constructor(callback: owned<Callback>) {
        this.call = move(callback);
    }
}

function contains(types: Slice<string>, kind: string): boolean {
    for (const type of types) {
        if (type === kind) {
            return true;
        }
    }
    return false;
}

class Subscription {
    readonly key: uint64;
    readonly listener: Weak<Listener>;
    readonly single: boolean;
    types: string[];
    pending: Entry[];
    scheduled: boolean;

    constructor(key: uint64, listener: Rc<Listener>, single: boolean) {
        this.key = key;
        this.listener = listener.downgrade();
        this.single = single;
        this.types = [];
        this.pending = [];
        this.scheduled = false;
    }

    observe(this: mut<Subscription>, types: Slice<string>, single: boolean): void {
        if (single !== this.single) {
            throw new Error("ERR_INVALID_ARG_VALUE: Cannot switch observation mode");
        }
        if (!single) {
            this.types.clear();
        }
        for (const type of types) {
            if (!contains(this.types, type)) {
                this.types.push(type);
            }
        }
    }

    append(this: mut<Subscription>, entry: Entry): boolean {
        this.pending.push(entry);
        if (this.scheduled) {
            return false;
        }
        this.scheduled = true;
        return true;
    }

    take(this: mut<Subscription>): Entry[] {
        return replace(this.pending, []);
    }
}

class History {
    rows: Entry[];
    active: Subscription[];
    nextKey: uint64;

    constructor() {
        this.rows = [];
        this.active = [];
        this.nextKey = 1;
    }

    find(key: uint64): uint32 | null {
        for (let i: uint32 = 0; i < this.active.len(); i += 1) {
            if (this.active[i].key === key) {
                return i;
            }
        }
        return null;
    }

    subscribe(this: mut<History>, listener: Rc<Listener>, single: boolean): uint64 {
        const key = this.nextKey;
        if (key === 0xffffffffffffffff) {
            throw new Error("Too many performance observer registrations");
        }
        this.nextKey += 1;
        this.active.push(new Subscription(key, listener, single));
        return key;
    }

    observe(this: mut<History>, key: uint64, types: Slice<string>, single: boolean, buffered: boolean): boolean {
        const index = this.find(key);
        if (index === null) {
            throw new Error("Missing performance observer");
        }
        this.active[index].observe(types, single);
        if (!single || !buffered) {
            return false;
        }
        let schedule = false;
        for (const entry of this.rows) {
            if (contains(types, entry.kind) && this.active[index].append(entry)) {
                schedule = true;
            }
        }
        return schedule;
    }

    publish(this: mut<History>, entry: Entry): uint64[] {
        this.rows.push(entry);
        let scheduled: uint64[] = [];
        for (let i: uint32 = 0; i < this.active.len(); i += 1) {
            if (!contains(this.active[i].types, entry.kind)) {
                continue;
            }
            if (this.active[i].append(entry)) {
                scheduled.push(this.active[i].key);
            }
        }
        return move(scheduled);
    }
}

export class Timeline {
    readonly history: Mutex<History>;
    constructor() {
        this.history = new Mutex<History>(new History());
    }
}

function create(): Timeline {
    return new Timeline();
}

async function deliver(owner: owned<Weak<Timeline>>, key: uint64): Task<void> {
    await timeoutWait(0, true);
    const source = owner.upgrade();
    if (source === null) {
        return;
    }
    let callback: Rc<Listener> | null = null;
    let rows: Entry[] = [];
    {
        let guard = source.value.history.lock();
        const index = guard.value.find(key);
        if (index === null) {
            return;
        }
        guard.value.active[index].scheduled = false;
        callback = guard.value.active[index].listener.upgrade();
        rows = guard.value.active[index].take();
    }
    if (callback !== null && rows.len() !== 0) {
        callback.value.call(select(rows, null, null));
    }
}

export function nativeRecord(
    name: string,
    kind: string,
    start: float64,
    duration: float64,
    detail: string | null,
): void {
    const source = slot<Timeline>(executor, create);
    let scheduled: uint64[] = [];
    {
        let guard = source.value.history.lock();
        scheduled = guard.value.publish(new Entry(name, kind, start, duration, detail));
    }
    for (const key of scheduled) {
        background(deliver(source.downgrade(), key));
    }
}

export function nativeClear(kind: string, name: string | null): void {
    const source = slot<Timeline>(executor, create);
    let guard = source.value.history.lock();
    let values: Entry[] = [];
    for (const row of guard.value.rows) {
        if (row.kind !== kind || (name !== null && row.name !== name)) {
            values.push(row);
        }
    }
    guard.value.rows = move(values);
}

export function nativeTimeline(): Rc<Timeline> {
    return slot<Timeline>(executor, create);
}

export function entries(source: Rc<Timeline>, kind: string | null, name: string | null): Entry[] {
    let guard = source.value.history.lock();
    return select(guard.value.rows, kind, name);
}

export function markTime(source: Rc<Timeline>, name: string): float64 {
    let guard = source.value.history.lock();
    let i = guard.value.rows.len();
    while (i > 0) {
        i -= 1;
        const row = guard.value.rows[i];
        if (row.kind === "mark" && row.name === name) {
            return row.start;
        }
    }
    throw new Error(`ERR_INVALID_ARG_VALUE: The "${name}" performance mark has not been set`);
}

export class Observer {
    private readonly source: Rc<Timeline>;
    private readonly listener: Rc<Listener>;
    private readonly key: Atomic<uint64>;

    constructor(callback: owned<Callback>) {
        this.source = slot<Timeline>(executor, create);
        this.listener = new Rc<Listener>(new Listener(move(callback)));
        this.key = new Atomic<uint64>(0);
    }

    observe(types: Slice<string>, single: boolean, buffered: boolean): void {
        let key = this.key.load();
        let schedule = false;
        {
            let guard = this.source.value.history.lock();
            if (key === 0) {
                key = guard.value.subscribe(this.listener, single);
                this.key.store(key);
            }
            schedule = guard.value.observe(key, types, single, buffered);
        }
        if (schedule) {
            background(deliver(this.source.downgrade(), key));
        }
    }

    take(): Entry[] {
        let guard = this.source.value.history.lock();
        const index = guard.value.find(this.key.load());
        if (index === null) {
            return [];
        }
        return guard.value.active[index].take();
    }

    disconnect(): void {
        let guard = this.source.value.history.lock();
        const index = guard.value.find(this.key.load());
        if (index !== null) {
            guard.value.active.remove(index);
        }
        this.key.store(0);
    }

    @drop
    release(this: mut<Observer>): void {
        try {
            this.disconnect();
        } catch (error) {
            uncaught(move(error));
        }
    }
}
