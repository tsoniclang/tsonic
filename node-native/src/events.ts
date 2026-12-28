import { Copyable } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";
import { Mutex, Atomic } from "lang:threads";
import { List, Entry } from "common:events/list";
import { Queue } from "common:collections/queue";
import { emitWarning } from "./events/warning";
import { Wake } from "./events/wake";

class EventChannel<T extends Copyable> implements Copyable {
    private readonly values: Shared<Mutex<Queue<T>>>;
    private readonly wake: Wake;

    constructor() {
        this.values = new Shared<Mutex<Queue<T>>>(new Mutex<Queue<T>>(new Queue<T>()));
        this.wake = new Wake();
    }

    push(value: T): void {
        {
            using guard = this.values.value.lock();
            guard.value.push(copy(value));
        }
        this.wake.wake();
    }

    hasValue(): boolean {
        using guard = this.values.value.lock();
        return guard.value.hasValue();
    }

    take(): T {
        using guard = this.values.value.lock();
        return guard.value.take();
    }

    wait(): Task<void> {
        return this.wake.wait();
    }
}

function warn(event: string): void {
    emitWarning("Possible EventEmitter memory leak detected for " + event, "MaxListenersExceededWarning");
}

class EmitterState<T extends Copyable> {
    private nextId: uint64;
    events: Map<string, List<(value: T) => void>>;
    errors: List<(value: Error) => void>;

    constructor() {
        this.nextId = 0;
        this.events = new Map<string, List<(value: T) => void>>();
        this.errors = new List<(value: Error) => void>();
    }

    allocateId(this: mut<EmitterState<T>>): uint64 {
        this.nextId += 1;
        return this.nextId;
    }
}

class SubscriptionGuard {
    private readonly subscription: EventSubscription;

    constructor(subscription: owned<EventSubscription>) {
        this.subscription = move(subscription);
    }

    @drop
    release(this: mut<SubscriptionGuard>): void {
        try {
            this.subscription.close();
        } catch {
        }
    }
}

export class EventSubscription {
    private readonly closed: Atomic<boolean>;
    private readonly remove: () => void;

    constructor(remove: owned<() => void>) {
        this.closed = new Atomic<boolean>(false);
        this.remove = move(remove);
    }

    close(): void {
        if (this.closed.load()) {
            return;
        }
        this.closed.store(true);
        this.remove();
    }

    isClosed(): boolean {
        return this.closed.load();
    }
}

export class EventEmitter<T extends Copyable> {
    private readonly state: Shared<Mutex<EmitterState<T>>>;
    private readonly max: Atomic<uint32>;

    constructor() {
        this.state = new Shared<Mutex<EmitterState<T>>>(new Mutex<EmitterState<T>>(new EmitterState<T>()));
        this.max = new Atomic<uint32>(defaultMaxListeners());
    }

    on(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener> {
        return this.register(event, move(listener), false, false);
    }

    addListener(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener> {
        return this.register(event, move(listener), false, false);
    }

    once(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener> {
        return this.register(event, move(listener), true, false);
    }

    prependListener(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener> {
        return this.register(event, move(listener), false, true);
    }

    prependOnceListener(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener> {
        return this.register(event, move(listener), true, true);
    }

    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener> {
        const state = copy(this.state);
        let id: uint64 = 0;
        let exceeded = false;
        {
            using guard = state.value.lock();
            id = guard.value.allocateId();
            exceeded = guard.value.errors.add(id, move(listener), false, false, this.max.load());
        }
        if (exceeded) warn("error");
        return makeSubscription<T>(state.weak(), null, move(id));
    }

    emit(event: string, value: T): boolean {
        const snapshot = ordinarySnapshot<T>(this.state, event);
        if (snapshot === null) return false;
        for (const entry of snapshot.value) {
            const registration: borrow<Entry<(value: T) => void>> = entry.value;
            if (registration.once) {
                if (!registration.claim()) continue;
                removeOrdinary<T>(this.state, event, registration.id.load());
            }
            registration.handler(copy(value));
        }
        return true;
    }

    emitError(error: Error): boolean {
        const snapshot = errorSnapshot<T>(this.state);
        if (snapshot.value.count === 0) throw new Error(error.message);
        for (const entry of snapshot.value) entry.value.handler(error);
        return true;
    }

    removeAllListeners(): void {
        this.removeAllListeners(null);
    }

    removeAllListeners(event: string | null): void {
        const state = copy(this.state);
        // Release callbacks after unlock. A captured owner may call this emitter on drop.
        let removed: List<(value: T) => void> | null = null;
        let errors: List<(value: Error) => void> | null = null;
        let all: Map<string, List<(value: T) => void>> | null = null;
        {
            using guard = state.value.lock();
            if (event === null) {
                all = replace(guard.value.events, new Map<string, List<(value: T) => void>>());
                errors = replace(guard.value.errors, new List<(value: Error) => void>());
            } else {
                removed = guard.value.events.remove(event);
                if (event === "error") errors = replace(guard.value.errors, new List<(value: Error) => void>());
            }
        }
    }

    listenerCount(event: string): uint32 {
        const state = copy(this.state);
        using guard = state.value.lock();
        let total: uint32 = 0;
        if (guard.value.events.has(event)) {
            total += guard.value.events[event].entries.count;
        }
        if (event === "error") {
            total += guard.value.errors.entries.count;
        }
        return total;
    }

    eventNames(): string[] {
        const state = copy(this.state);
        using guard = state.value.lock();
        let names: string[] = [];
        for (const entry of guard.value.events) {
            names.add(copy(entry.key));
        }
        if (guard.value.errors.entries.count > 0 && !guard.value.events.has("error")) names.add("error");
        return move(names);
    }

    getMaxListeners(): uint32 {
        return this.max.load();
    }

    setMaxListeners(count: uint32): void {
        this.max.store(count);
    }

    private register(
        event: string,
        listener: owned<(value: T) => void>,
        once: boolean,
        first: boolean
    ): origins<EventSubscription, listener> {
        const state = copy(this.state);
        let id: uint64 = 0;
        let exceeded = false;
        {
            using guard = state.value.lock();
            id = guard.value.allocateId();
            if (!guard.value.events.has(event)) {
                guard.value.events.set(event, new List<(value: T) => void>());
            }
            exceeded = guard.value.events[event].add(id, move(listener), once, first, this.max.load());
        }
        if (exceeded) warn(event);
        const name = copy(event);
        return makeSubscription<T>(state.weak(), move(name), move(id));
    }
}

function ordinarySnapshot<T extends Copyable>(
    state: Shared<Mutex<EmitterState<T>>>, event: string
): Shared<Shared<Entry<(value: T) => void>>[]> | null {
    using guard = state.value.lock();
    if (!guard.value.events.has(event)) return null;
    return guard.value.events[event].snapshot();
}

function errorSnapshot<T extends Copyable>(state: Shared<Mutex<EmitterState<T>>>): Shared<Shared<Entry<(value: Error) => void>>[]> {
    using guard = state.value.lock();
    return guard.value.errors.snapshot();
}

function makeSubscription<T extends Copyable>(
    state: owned<Weak<Mutex<EmitterState<T>>>>,
    event: owned<string | null>,
    id: owned<uint64>
): EventSubscription {
    return new EventSubscription(move((): void => {
        const live = state.upgrade();
        if (live === null) {
            return;
        }
        if (event === null) {
            removeError<T>(live, id);
        } else {
            removeOrdinary<T>(live, event, id);
        }
    }));
}

function removeError<T extends Copyable>(state: Shared<Mutex<EmitterState<T>>>, id: uint64): void {
    let removed: Shared<Entry<(value: Error) => void>> | null = null;
    {
        using guard = state.value.lock();
        removed = guard.value.errors.remove(id);
    }
}

function removeOrdinary<T extends Copyable>(
    state: Shared<Mutex<EmitterState<T>>>,
    event: string,
    id: uint64
): void {
    let removed: Shared<Entry<(value: T) => void>> | null = null;
    {
        using guard = state.value.lock();
        if (!guard.value.events.has(event)) return;
        removed = guard.value.events[event].remove(id);
        if (guard.value.events[event].entries.count === 0) guard.value.events.remove(event);
    }
}

export async function once<T extends Copyable>(emitter: EventEmitter<T>, event: string): Task<T> {
    const channel = new EventChannel<T>();
    const callbackChannel = copy(channel);
    const subscription = emitter.once(event, move((value: T): void => {
        callbackChannel.push(value);
    }));
    const cleanup = new SubscriptionGuard(move(subscription));
    while (true) {
        if (channel.hasValue()) {
            return channel.take();
        }
        await channel.wait();
    }
}

export function on<T extends Copyable>(emitter: EventEmitter<T>, event: string): AsyncSequence<T> {
    const channel = new EventChannel<T>();
    const callbackChannel = copy(channel);
    const subscription = emitter.on(event, move((value: T): void => {
        callbackChannel.push(value);
    }));
    const cleanup = new SubscriptionGuard(move(subscription));
    return consume(move(channel), move(cleanup));
}

async function* consume<T extends Copyable>(
    channel: owned<EventChannel<T>>,
    cleanup: owned<SubscriptionGuard>
): AsyncSequence<T> {
    while (true) {
        if (channel.hasValue()) {
            yield channel.take();
        } else {
            await channel.wait();
        }
    }
}

export function defaultMaxListeners(): uint32 {
    return 10;
}

export function eventNames<T extends Copyable>(emitter: EventEmitter<T>): string[] {
    return emitter.eventNames();
}

export function getMaxListeners<T extends Copyable>(emitter: EventEmitter<T>): uint32 {
    return emitter.getMaxListeners();
}

export function listenerCount<T extends Copyable>(emitter: EventEmitter<T>, event: string): uint32 {
    return emitter.listenerCount(event);
}

export function setMaxListeners<T extends Copyable>(emitter: EventEmitter<T>, count: uint32): void {
    emitter.setMaxListeners(count);
}
