import { Atomic } from "common:atomic";
import { Map } from "common:collections";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc, Weak } from "common:rc";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";

import { emitWarning } from "./events/warning";
import { Wake } from "common:tasks/completion";

class QueueState<T extends Clone> {
    private incoming: T[];
    private ready: T[];

    constructor() {
        this.incoming = [];
        this.ready = [];
    }

    push(this: mut<QueueState<T>>, value: owned<T>): void {
        this.incoming.push(move(value));
    }

    hasValue(): boolean {
        return this.incoming.len() !== 0 || this.ready.len() !== 0;
    }

    take(this: mut<QueueState<T>>): T {
        if (this.ready.len() === 0) {
            while (this.incoming.len() !== 0) {
                this.ready.push(this.incoming.remove(this.incoming.len() - 1));
            }
        }
        return this.ready.remove(this.ready.len() - 1);
    }
}

class EventChannel<T extends Clone> implements Clone {
    private readonly values: Rc<Mutex<QueueState<T>>>;
    private readonly wake: Wake;

    constructor() {
        this.values = new Rc<Mutex<QueueState<T>>>(new Mutex<QueueState<T>>(new QueueState<T>()));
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

class Registration<A> {
    readonly id: uint64;
    readonly once: boolean;
    readonly callback: (value: A) => void;
    private readonly fired: Atomic<boolean>;

    constructor(id: uint64, once: boolean, callback: owned<(value: A) => void>) {
        this.id = id;
        this.once = once;
        this.callback = move(callback);
        this.fired = new Atomic<boolean>(false);
    }

    claim(): boolean {
        if (this.fired.load()) {
            return false;
        }
        this.fired.store(true);
        return true;
    }
}

class Listeners<A> {
    entries: Rc<Registration<A>>[];
    saved: Rc<Rc<Registration<A>>[]> | null;
    private warned: boolean;

    constructor() {
        this.entries = [];
        this.saved = null;
        this.warned = false;
    }

    add(this: mut<Listeners<A>>, item: owned<Rc<Registration<A>>>, first: boolean, maximum: uint32): boolean {
        this.saved = null;
        if (first) {
            this.entries.insert(0, move(item));
        } else {
            this.entries.push(move(item));
        }
        if (maximum === 0 || this.warned || this.entries.len() <= maximum) {
            return false;
        }
        this.warned = true;
        return true;
    }

    snapshot(this: mut<Listeners<A>>): Rc<Rc<Registration<A>>[]> {
        if (this.saved !== null) {
            return this.saved.clone();
        }
        const entries = new Rc<Rc<Registration<A>>[]>(copyRegistrations<A>(this.entries));
        this.saved = entries.clone();
        return move(entries);
    }

    remove(this: mut<Listeners<A>>, id: uint64): Rc<Registration<A>> | null {
        for (let i: uint32 = 0; i < this.entries.len(); i += 1) {
            if (this.entries[i].value.id === id) {
                this.saved = null;
                if (this.entries.len() === 1) {
                    this.warned = false;
                }
                return this.entries.remove(i);
            }
        }
        return null;
    }
}

function warn(event: string): void {
    emitWarning("Possible EventEmitter memory leak detected for " + event, "MaxListenersExceededWarning");
}

class EmitterState<T extends Clone> {
    private nextId: uint64;
    events: Map<string, Listeners<T>>;
    errors: Listeners<Error>;

    constructor() {
        this.nextId = 0;
        this.events = new Map<string, Listeners<T>>();
        this.errors = new Listeners<Error>();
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
            const registration = makeRegistration<Error>(id, false, move(listener));
            exceeded = guard.value.errors.add(move(registration), false, this.max.load());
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
            const registration: borrow<Registration<T>> = entry.value;
            if (registration.once) {
                if (!registration.claim()) {
                    continue;
                }
                removeOrdinary<T>(this.state, event, registration.id);
            }
            registration.callback(value.clone());
        }
        return true;
    }

    emitError(error: Error): boolean {
        const snapshot = errorSnapshot<T>(this.state);
        if (snapshot.value.len() === 0) {
            throw new Error(error.message);
        }
        for (const entry of snapshot.value) {
            entry.value.callback(error);
        }
        return true;
    }

    removeAllListeners(): void {
        this.removeAllListeners(null);
    }

    removeAllListeners(event: string | null): void {
        const state = this.state.clone();
        // Release callbacks after unlock. A captured owner may call this emitter on drop.
        let removed: Listeners<T> | null = null;
        let errors: Listeners<Error> | null = null;
        let all: Map<string, Listeners<T>> | null = null;
        {
            let guard = state.value.lock();
            if (event === null) {
                all = replace(guard.value.events, new Map<string, Listeners<T>>());
                errors = replace(guard.value.errors, new Listeners<Error>());
            } else {
                removed = guard.value.events.remove(event);
                if (event === "error") {
                    errors = replace(guard.value.errors, new Listeners<Error>());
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
            const registration = makeRegistration<T>(id, once, move(listener));
            if (!guard.value.events.containsKey(event)) {
                guard.value.events.set(event, new Listeners<T>());
            }
            exceeded = guard.value.events[event].add(move(registration), first, this.max.load());
        }
        if (exceeded) {
            warn(event);
        }
        const name = event.clone();
        return makeSubscription<T>(state.downgrade(), move(name), move(id));
    }
}

function copyRegistrations<A>(items: Rc<Registration<A>>[]): Rc<Registration<A>>[] {
    let snapshot: Rc<Registration<A>>[] = [];
    snapshot.reserve(items.len());
    for (let i: uint32 = 0; i < items.len(); i += 1) {
        snapshot.push(items[i].clone());
    }
    return move(snapshot);
}

function ordinarySnapshot<T extends Clone>(
    state: Rc<Mutex<EmitterState<T>>>,
    event: string,
): Rc<Rc<Registration<T>>[]> | null {
    let guard = state.value.lock();
    {
        const list = guard.value.events.get(event);
        if (list === null) {
            return null;
        }
        if (list.saved !== null) {
            return list.saved.clone();
        }
    }
    return guard.value.events[event].snapshot();
}

function errorSnapshot<T extends Clone>(state: Rc<Mutex<EmitterState<T>>>): Rc<Rc<Registration<Error>>[]> {
    let guard = state.value.lock();
    return guard.value.errors.snapshot();
}

function makeRegistration<A>(id: uint64, once: boolean, listener: owned<(value: A) => void>): Rc<Registration<A>> {
    return new Rc<Registration<A>>(new Registration<A>(id, once, move(listener)));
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
    let removed: Rc<Registration<Error>> | null = null;
    {
        let guard = state.value.lock();
        removed = guard.value.errors.remove(id);
    }
}

function removeOrdinary<T extends Clone>(state: Rc<Mutex<EmitterState<T>>>, event: string, id: uint64): void {
    let removed: Rc<Registration<T>> | null = null;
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
