import { Copyable } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";
import { Mutex, Atomic } from "lang:threads";
import { emitWarning } from "./events/warning";
import { Wake } from "./events/wake";

class QueueState<T extends Copyable> {
    private incoming: T[];
    private ready: T[];

    constructor() {
        this.incoming = [];
        this.ready = [];
    }

    push(this: mut<QueueState<T>>, value: owned<T>): void {
        this.incoming.add(move(value));
    }

    hasValue(): boolean {
        return this.incoming.count !== 0 || this.ready.count !== 0;
    }

    take(this: mut<QueueState<T>>): T {
        if (this.ready.count === 0) {
            while (this.incoming.count !== 0) {
                this.ready.add(this.incoming.remove(this.incoming.count - 1));
            }
        }
        return this.ready.remove(this.ready.count - 1);
    }
}

class EventChannel<T extends Copyable> implements Copyable {
    private readonly values: Shared<Mutex<QueueState<T>>>;
    private readonly wake: Wake;

    constructor() {
        this.values = new Shared<Mutex<QueueState<T>>>(new Mutex<QueueState<T>>(new QueueState<T>()));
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
    entries: Shared<Registration<A>>[];
    saved: Shared<Shared<Registration<A>>[]> | null;
    private warned: boolean;

    constructor() {
        this.entries = [];
        this.saved = null;
        this.warned = false;
    }

    add(this: mut<Listeners<A>>, item: owned<Shared<Registration<A>>>, first: boolean, maximum: uint32): boolean {
        this.saved = null;
        if (first) this.entries.insert(0, move(item));
        else this.entries.add(move(item));
        if (maximum === 0 || this.warned || this.entries.count <= maximum) return false;
        this.warned = true;
        return true;
    }

    snapshot(this: mut<Listeners<A>>): Shared<Shared<Registration<A>>[]> {
        if (this.saved !== null) return copy(this.saved);
        const entries = new Shared<Shared<Registration<A>>[]>(copyRegistrations<A>(this.entries));
        this.saved = copy(entries);
        return move(entries);
    }

    remove(this: mut<Listeners<A>>, id: uint64): Shared<Registration<A>> | null {
        for (let i: uint32 = 0; i < this.entries.count; i += 1) {
            if (this.entries[i].value.id === id) {
                this.saved = null;
                if (this.entries.count === 1) this.warned = false;
                return this.entries.remove(i);
            }
        }
        return null;
    }
}

function warn(event: string): void {
    emitWarning("Possible EventEmitter memory leak detected for " + event, "MaxListenersExceededWarning");
}

class EmitterState<T extends Copyable> {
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
            const registration = makeRegistration<Error>(id, false, move(listener));
            exceeded = guard.value.errors.add(move(registration), false, this.max.load());
        }
        if (exceeded) warn("error");
        return makeSubscription<T>(state.weak(), null, move(id));
    }

    emit(event: string, value: T): boolean {
        const snapshot = ordinarySnapshot<T>(this.state, event);
        if (snapshot === null) return false;
        for (const entry of snapshot.value) {
            const registration: borrow<Registration<T>> = entry.value;
            if (registration.once) {
                if (!registration.claim()) continue;
                removeOrdinary<T>(this.state, event, registration.id);
            }
            registration.callback(copy(value));
        }
        return true;
    }

    emitError(error: Error): boolean {
        const snapshot = errorSnapshot<T>(this.state);
        if (snapshot.value.count === 0) throw new Error(error.message);
        for (const entry of snapshot.value) entry.value.callback(error);
        return true;
    }

    removeAllListeners(): void {
        this.removeAllListeners(null);
    }

    removeAllListeners(event: string | null): void {
        const state = copy(this.state);
        // Release callbacks after unlock. A captured owner may call this emitter on drop.
        let removed: Listeners<T> | null = null;
        let errors: Listeners<Error> | null = null;
        let all: Map<string, Listeners<T>> | null = null;
        {
            using guard = state.value.lock();
            if (event === null) {
                all = replace(guard.value.events, new Map<string, Listeners<T>>());
                errors = replace(guard.value.errors, new Listeners<Error>());
            } else {
                removed = guard.value.events.remove(event);
                if (event === "error") errors = replace(guard.value.errors, new Listeners<Error>());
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
            const registration = makeRegistration<T>(id, once, move(listener));
            if (!guard.value.events.has(event)) {
                guard.value.events.set(event, new Listeners<T>());
            }
            exceeded = guard.value.events[event].add(move(registration), first, this.max.load());
        }
        if (exceeded) warn(event);
        const name = copy(event);
        return makeSubscription<T>(state.weak(), move(name), move(id));
    }
}

function copyRegistrations<A>(items: Shared<Registration<A>>[]): Shared<Registration<A>>[] {
    let snapshot: Shared<Registration<A>>[] = [];
    snapshot.reserve(items.count);
    for (let i: uint32 = 0; i < items.count; i += 1) {
        snapshot.add(copy(items[i]));
    }
    return move(snapshot);
}

function ordinarySnapshot<T extends Copyable>(
    state: Shared<Mutex<EmitterState<T>>>, event: string
): Shared<Shared<Registration<T>>[]> | null {
    using guard = state.value.lock();
    {
        const list = guard.value.events.get(event);
        if (list === null) return null;
        if (list.saved !== null) return copy(list.saved);
    }
    return guard.value.events[event].snapshot();
}

function errorSnapshot<T extends Copyable>(state: Shared<Mutex<EmitterState<T>>>): Shared<Shared<Registration<Error>>[]> {
    using guard = state.value.lock();
    return guard.value.errors.snapshot();
}

function makeRegistration<A>(
    id: uint64,
    once: boolean,
    listener: owned<(value: A) => void>
): Shared<Registration<A>> {
    return new Shared<Registration<A>>(new Registration<A>(id, once, move(listener)));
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
    let removed: Shared<Registration<Error>> | null = null;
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
    let removed: Shared<Registration<T>> | null = null;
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
