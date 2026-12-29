import { Atomic } from "common:atomic";
import { Map } from "common:collections";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc, Weak } from "common:rc";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";

import { List, Entry } from "common:events/list";
import { Queue } from "common:collections/queue";
import { emitWarning } from "./events/warning";
import { Wake } from "common:tasks/completion";

class EventChannel<T extends Clone> implements Clone {
    private readonly values: Rc<Mutex<Queue<T>>>;
    private readonly wake: Wake;

    constructor() {
        this.values = new Rc<Mutex<Queue<T>>>(new Mutex<Queue<T>>(new Queue<T>()));
        this.wake = new Wake();
    }

    push(value: T): void {
        {
            let guard = this.values.value.lock();
            guard.value.push(value.clone());
        }
        this.wake.wake();
    }

    hasValue(): boolean {
        let guard = this.values.value.lock();
        return guard.value.hasValue();
    }

    take(): T {
        let guard = this.values.value.lock();
        return guard.value.take();
    }

    wait(): Task<void> {
        return this.wake.wait();
    }
}

function warn(event: string): void {
    emitWarning("Possible EventEmitter memory leak detected for " + event, "MaxListenersExceededWarning");
}

class EmitterState<T extends Clone> {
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
        } catch {}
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

export class EventEmitter<T extends Clone> {
    private readonly state: Rc<Mutex<EmitterState<T>>>;
    private readonly max: Atomic<uint32>;

    constructor() {
        this.state = new Rc<Mutex<EmitterState<T>>>(new Mutex<EmitterState<T>>(new EmitterState<T>()));
        this.max = new Atomic<uint32>(defaultMaxListeners());
    }

    on(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener> {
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
        const state = this.state.clone();
        let id: uint64 = 0;
        let exceeded = false;
        {
            let guard = state.value.lock();
            id = guard.value.allocateId();
            exceeded = guard.value.errors.add(id, move(listener), false, false, this.max.load());
        }
        if (exceeded) {
            warn("error");
        }
        return makeSubscription<T>(state.downgrade(), null, move(id));
    }

    emit(event: string, value: T): boolean {
        const snapshot = ordinarySnapshot<T>(this.state, event);
        if (snapshot === null) {
            return false;
        }
        for (const entry of snapshot.value) {
            const registration: borrow<Entry<(value: T) => void>> = entry.value;
            if (registration.once) {
                if (!registration.claim()) {
                    continue;
                }
                removeOrdinary<T>(this.state, event, registration.id.load());
            }
            registration.handler(value.clone());
        }
        return true;
    }

    emitError(error: Error): boolean {
        const snapshot = errorSnapshot<T>(this.state);
        if (snapshot.value.len() === 0) {
            throw new Error(error.message);
        }
        for (const entry of snapshot.value) {
            entry.value.handler(error);
        }
        return true;
    }

    removeAllListeners(): void {
        this.removeAllListeners(null);
    }

    removeAllListeners(event: string | null): void {
        const state = this.state.clone();
        // Release callbacks after unlock. A captured owner may call this emitter on drop.
        let removed: List<(value: T) => void> | null = null;
        let errors: List<(value: Error) => void> | null = null;
        let all: Map<string, List<(value: T) => void>> | null = null;
        {
            let guard = state.value.lock();
            if (event === null) {
                all = replace(guard.value.events, new Map<string, List<(value: T) => void>>());
                errors = replace(guard.value.errors, new List<(value: Error) => void>());
            } else {
                removed = guard.value.events.remove(event);
                if (event === "error") {
                    errors = replace(guard.value.errors, new List<(value: Error) => void>());
                }
            }
        }
    }

    listenerCount(event: string): uint32 {
        const state = this.state.clone();
        let guard = state.value.lock();
        let total: uint32 = 0;
        if (guard.value.events.containsKey(event)) {
            total += guard.value.events[event].entries.len();
        }
        if (event === "error") {
            total += guard.value.errors.entries.len();
        }
        return total;
    }

    eventNames(): string[] {
        const state = this.state.clone();
        let guard = state.value.lock();
        let names: string[] = [];
        for (const entry of guard.value.events) {
            names.push(entry.key.clone());
        }
        if (guard.value.errors.entries.len() > 0 && !guard.value.events.containsKey("error")) {
            names.push("error");
        }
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
        first: boolean,
    ): origins<EventSubscription, listener> {
        const state = this.state.clone();
        let id: uint64 = 0;
        let exceeded = false;
        {
            let guard = state.value.lock();
            id = guard.value.allocateId();
            if (!guard.value.events.containsKey(event)) {
                guard.value.events.set(event, new List<(value: T) => void>());
            }
            exceeded = guard.value.events[event].add(id, move(listener), once, first, this.max.load());
        }
        if (exceeded) {
            warn(event);
        }
        const name = event.clone();
        return makeSubscription<T>(state.downgrade(), move(name), move(id));
    }
}

function ordinarySnapshot<T extends Clone>(
    state: Rc<Mutex<EmitterState<T>>>,
    event: string,
): Rc<Rc<Entry<(value: T) => void>>[]> | null {
    let guard = state.value.lock();
    if (!guard.value.events.containsKey(event)) {
        return null;
    }
    return guard.value.events[event].snapshot();
}

function errorSnapshot<T extends Clone>(state: Rc<Mutex<EmitterState<T>>>): Rc<Rc<Entry<(value: Error) => void>>[]> {
    let guard = state.value.lock();
    return guard.value.errors.snapshot();
}

function makeSubscription<T extends Clone>(
    state: owned<Weak<Mutex<EmitterState<T>>>>,
    event: owned<string | null>,
    id: owned<uint64>,
): EventSubscription {
    return new EventSubscription(
        move((): void => {
            const live = state.upgrade();
            if (live === null) {
                return;
            }
            if (event === null) {
                removeError<T>(live, id);
            } else {
                removeOrdinary<T>(live, event, id);
            }
        }),
    );
}

function removeError<T extends Clone>(state: Rc<Mutex<EmitterState<T>>>, id: uint64): void {
    let removed: Rc<Entry<(value: Error) => void>> | null = null;
    {
        let guard = state.value.lock();
        removed = guard.value.errors.remove(id);
    }
}

function removeOrdinary<T extends Clone>(state: Rc<Mutex<EmitterState<T>>>, event: string, id: uint64): void {
    let removed: Rc<Entry<(value: T) => void>> | null = null;
    {
        let guard = state.value.lock();
        if (!guard.value.events.containsKey(event)) {
            return;
        }
        removed = guard.value.events[event].remove(id);
        if (guard.value.events[event].entries.len() === 0) {
            guard.value.events.remove(event);
        }
    }
}

export async function once<T extends Clone>(emitter: EventEmitter<T>, event: string): Task<T> {
    const channel = new EventChannel<T>();
    const callbackChannel = channel.clone();
    const subscription = emitter.once(
        event,
        move((value: T): void => {
            callbackChannel.push(value);
        }),
    );
    const cleanup = new SubscriptionGuard(move(subscription));
    while (true) {
        if (channel.hasValue()) {
            return channel.take();
        }
        await channel.wait();
    }
}

export function on<T extends Clone>(emitter: EventEmitter<T>, event: string): AsyncSequence<T> {
    const channel = new EventChannel<T>();
    const callbackChannel = channel.clone();
    const subscription = emitter.on(
        event,
        move((value: T): void => {
            callbackChannel.push(value);
        }),
    );
    const cleanup = new SubscriptionGuard(move(subscription));
    return consume(move(channel), move(cleanup));
}

async function* consume<T extends Clone>(
    channel: owned<EventChannel<T>>,
    cleanup: owned<SubscriptionGuard>,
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
