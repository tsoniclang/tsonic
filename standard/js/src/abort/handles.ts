import { EventSubscription, closedSubscriptionHandle, SubscriptionHandle } from "../subscriptions/handle";
import { reportError } from "../subscriptions/report";

class Listener {
    readonly id: uint32;
    readonly closed: Shared<Atomic<boolean>>;
    readonly run: (reason: string) => void;

    constructor(id: uint32, closed: owned<Shared<Atomic<boolean>>>, run: owned<(reason: string) => void>) {
        this.id = id;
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
    next: uint32;
    listeners: Listener[];
    parents: Parent[];

    constructor() {
        this.reason = null;
        this.next = 0;
        this.listeners = [];
        this.parents = [];
    }

    @drop
    disconnect(this: mut<State>): void {
        for (const listener of this.listeners) listener.closed.value.store(true);
    }
}

function detach(weak: Weak<Mutex<State>>, id: uint32): void {
    const state = weak.upgrade();
    if (state === null) return;
    let removed: Listener;
    {
        using guard = state.value.lock();
        if (guard.value.reason !== null) return;
        let index: uint32 = 0;
        while (guard.value.listeners[index].id !== id) index += 1;
        removed = guard.value.listeners.remove(index);
    }
}

function abort(state: Shared<Mutex<State>>, reason: string): void {
    let listeners: Listener[];
    {
        let parents: Parent[];
        {
            using guard = state.value.lock();
            if (guard.value.reason !== null) return;
            guard.value.reason = reason;
            listeners = replace(guard.value.listeners, []);
            parents = replace(guard.value.parents, []);
        }
        // Disconnect from parents after unlocking and before calling user code.
    }
    for (const listener of listeners) {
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
        let id: uint32;
        {
            using guard = this.state.value.lock();
            if (guard.value.reason !== null) return new EventSubscription(closedSubscriptionHandle());
            id = guard.value.next;
            guard.value.next += 1;
            guard.value.listeners.add(new Listener(id, copy(closed), move(run)));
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
