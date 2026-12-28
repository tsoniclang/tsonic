import { Copyable } from "lang:capabilities";
import { drop } from "lang:classes";
import { Mutex, Atomic } from "lang:threads";
import { List, Entry } from "common:events/list";
import { EventSubscription, closedSubscriptionHandle, SubscriptionHandle } from "../subscriptions/handle";
import { reportError } from "../subscriptions/report";

class Listener {
    readonly closed: Shared<Atomic<boolean>>;
    readonly run: (reason: string) => void;

    constructor(closed: owned<Shared<Atomic<boolean>>>, run: owned<(reason: string) => void>) {
        this.closed = move(closed);
        this.run = move(run);
    }
}

class Parent {
    readonly source: NativeAbortSignal;
    link: EventSubscription;

    constructor(source: NativeAbortSignal, link: owned<EventSubscription>) {
        this.source = copy(source);
        this.link = move(link);
    }

    @drop
    disconnect(this: mut<Parent>): void {
        try { this.link.close(); }
        catch (error) { reportError(move(error)); }
    }
}

class State {
    reason: string | null;
    listeners: List<Listener>;
    parents: Parent[];

    constructor() {
        this.reason = null;
        this.listeners = new List<Listener>();
        this.parents = [];
    }

    @drop
    disconnect(this: mut<State>): void {
        for (const entry of this.listeners.entries) entry.value.handler.closed.value.store(true);
    }
}

function detach(weak: Weak<Mutex<State>>, id: uint64): void {
    const state = weak.upgrade();
    if (state === null) return;
    let removed: Shared<Entry<Listener>> | null = null;
    {
        using guard = state.value.lock();
        if (guard.value.reason !== null) return;
        removed = guard.value.listeners.remove(id);
    }
}

function abort(state: Shared<Mutex<State>>, reason: string): void {
    let listeners: Shared<Entry<Listener>>[];
    {
        let parents: Parent[];
        {
            using guard = state.value.lock();
            if (guard.value.reason !== null) return;
            guard.value.reason = reason;
            listeners = guard.value.listeners.drain();
            parents = replace(guard.value.parents, []);
        }
        // Disconnect from parents after unlocking and before calling user code.
    }
    for (const entry of listeners) {
        const listener: borrow<Listener> = entry.value.handler;
        if (listener.closed.value.load()) continue;
        listener.closed.value.store(true);
        try { listener.run(reason); }
        catch (error) { reportError(move(error)); }
    }
}

export class NativeAbortSignal implements Copyable {
    private readonly state: Shared<Mutex<State>>;

    constructor() {
        this.state = new Shared<Mutex<State>>(new Mutex<State>(new State()));
    }

    abort(reason: string): void {
        abort(this.state, reason);
    }

    reason(): string | null {
        using guard = this.state.value.lock();
        return guard.value.reason;
    }

    listen(run: owned<(reason: string) => void>): EventSubscription {
        const closed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
        let id: uint64;
        {
            using guard = this.state.value.lock();
            if (guard.value.reason !== null) return new EventSubscription(closedSubscriptionHandle());
            id = guard.value.listeners.append(new Listener(copy(closed), move(run)));
        }
        const weak = this.state.weak();
        const key = id;
        const handle = new SubscriptionHandle(move((): void => { detach(weak, key); }), closed);
        return new EventSubscription(handle);
    }

    follow(source: NativeAbortSignal): void {
        const weak = this.state.weak();
        const link = source.listen(move((reason: string): void => {
            const target = weak.upgrade();
            if (target !== null) abort(target, reason);
        }));
        using guard = this.state.value.lock();
        guard.value.parents.add(new Parent(source, move(link)));
    }
}
