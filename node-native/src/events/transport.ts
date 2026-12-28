import { EventSubscription } from "../events";

export declare class NativeTurn implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeTurn(handler: owned<() => void>): NativeTurn;
declare function nativeRefresh(turn: NativeTurn): void;
export declare function uncaught(error: Error): void;
export declare function nativeCancel(turn: NativeTurn): void;

export class Entry<F> {
    readonly id: Atomic<uint64>;
    readonly handler: F;

    constructor(handler: owned<F>) {
        this.id = new Atomic<uint64>(0);
        this.handler = move(handler);
    }
}

class List<F> {
    entries: Shared<Entry<F>>[];
    next: uint64;

    constructor() {
        this.entries = [];
        this.next = 1;
    }
}

function detach<F>(list: Weak<Mutex<List<F>>>, id: uint64): void {
    const live = list.upgrade();
    if (live === null) return;
    let removed: Shared<Entry<F>> | null = null;
    {
        using guard = live.value.lock();
        for (let i: uint32 = 0; i < guard.value.entries.count; i += 1) {
            if (guard.value.entries[i].value.id.load() === id) {
                guard.value.entries[i].value.id.store(0);
                removed = guard.value.entries.remove(i);
                break;
            }
        }
    }
}

export class Listeners<F> implements Copyable {
    private readonly list: Shared<Mutex<List<F>>>;

    constructor() {
        this.list = new Shared<Mutex<List<F>>>(new Mutex<List<F>>(new List<F>()));
    }

    add(handler: owned<F>): origins<EventSubscription, handler> {
        const entry = new Shared<Entry<F>>(new Entry<F>(move(handler)));
        let id: uint64 = 0;
        {
            using guard = this.list.value.lock();
            id = guard.value.next;
            guard.value.next += 1;
            entry.value.id.store(id);
            guard.value.entries.add(move(entry));
        }
        const weak = this.list.weak();
        return new EventSubscription(move((): void => { detach<F>(weak, id); }));
    }

    clear(): void {
        let entries: Shared<Entry<F>>[] = [];
        {
            using guard = this.list.value.lock();
            entries = replace(guard.value.entries, []);
        }
        for (const entry of entries) entry.value.id.store(0);
    }

    snapshot(): Shared<Entry<F>>[] {
        using guard = this.list.value.lock();
        let result: Shared<Entry<F>>[] = [];
        for (const entry of guard.value.entries) result.add(copy(entry));
        return move(result);
    }
}

export function emitError(list: Listeners<(error: Error) => void>, error: Error): boolean {
    let delivered = false;
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() === 0) continue;
        delivered = true;
        try { entry.value.handler(error); }
        catch (failure) { uncaught(failure); }
    }
    return delivered;
}

export function emitUncaught(list: Listeners<(error: Error) => void>, error: Error): void {
    if (!emitError(list, error)) uncaught(error);
}

export async function dispatch(
    task: owned<Task<void>>, failure: owned<((error: Error) => void) | null>
): Task<void> {
    try {
        await move(task);
    } catch (error) {
        if (failure === null) throw move(error);
        failure(error);
    }
}

class Watch {
    task: Task<void> | null;
    error: Error | null;
    turn: NativeTurn | null;

    constructor() {
        this.task = null;
        this.error = null;
        this.turn = null;
    }
}

function finish(owner: Shared<Mutex<Watch>>): void {
    using guard = owner.value.lock();
    const turn = guard.value.turn;
    if (turn !== null) nativeCancel(turn);
    const error = replace(guard.value.error, null);
    if (error !== null) throw move(error);
}

async function observe(
    task: owned<Task<void>>, owner: owned<Weak<Mutex<Watch>>>, turn: NativeTurn
): Task<void> {
    let error: Error | null = null;
    try { await move(task); }
    catch (fault) { error = move(fault); }
    const live = owner.upgrade();
    if (live === null) return;
    using guard = live.value.lock();
    guard.value.error = move(error);
    nativeRefresh(turn);
}

// The loop holds this one task across a listener closing its own source.
// The next turn releases a settled frame after its final call returns.
export function watchSource(task: owned<Task<void>>): NativeTurn {
    const owner = new Shared<Mutex<Watch>>(new Mutex<Watch>(new Watch()));
    const live = copy(owner);
    const turn = nativeTurn(move((): void => { finish(live); }));
    const work = observe(move(task), owner.weak(), turn);
    using guard = owner.value.lock();
    guard.value.turn = turn;
    guard.value.task = move(work);
    return turn;
}
