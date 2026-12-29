import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc, Weak } from "common:rc";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";

import { List, Entry } from "common:events/list";
import { EventSubscription, closedSubscriptionHandle, SubscriptionHandle } from "../subscriptions/handle";
import { reportError } from "../subscriptions/report";

class Listener {
    readonly closed: Rc<Atomic<boolean>>;
    readonly run: (reason: string) => void;

    constructor(closed: owned<Rc<Atomic<boolean>>>, run: owned<(reason: string) => void>) {
        this.closed = move(closed);
        this.run = move(run);
    }
}

class Parent {
    readonly source: NativeAbortSignal;
    link: EventSubscription;

    constructor(source: NativeAbortSignal, link: owned<EventSubscription>) {
        this.source = source.clone();
        this.link = move(link);
    }

    @drop
    disconnect(this: mut<Parent>): void {
        try {
            this.link.close();
        } catch (error) {
            reportError(move(error));
        }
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
        for (const entry of this.listeners.entries) {
            entry.value.handler.closed.value.store(true);
        }
    }
}

function detach(weak: Weak<Mutex<State>>, id: uint64): void {
    const state = weak.upgrade();
    if (state === null) {
        return;
    }
    let removed: Rc<Entry<Listener>> | null = null;
    {
        let guard = state.value.lock();
        if (guard.value.reason !== null) {
            return;
        }
        removed = guard.value.listeners.remove(id);
    }
}

function abort(state: Rc<Mutex<State>>, reason: string): void {
    let listeners: Rc<Entry<Listener>>[];
    {
        let parents: Parent[];
        {
            let guard = state.value.lock();
            if (guard.value.reason !== null) {
                return;
            }
            guard.value.reason = reason;
            listeners = guard.value.listeners.drain();
            parents = replace(guard.value.parents, []);
        }
        // Disconnect from parents after unlocking and before calling user code.
    }
    for (const entry of listeners) {
        const listener: borrow<Listener> = entry.value.handler;
        if (listener.closed.value.load()) {
            continue;
        }
        listener.closed.value.store(true);
        try {
            listener.run(reason);
        } catch (error) {
            reportError(move(error));
        }
    }
}

export class NativeAbortSignal implements Clone {
    private readonly state: Rc<Mutex<State>>;

    constructor() {
        this.state = new Rc<Mutex<State>>(new Mutex<State>(new State()));
    }

    abort(reason: string): void {
        abort(this.state, reason);
    }

    reason(): string | null {
        let guard = this.state.value.lock();
        return guard.value.reason;
    }

    listen(run: owned<(reason: string) => void>): EventSubscription {
        const closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
        let id: uint64;
        {
            let guard = this.state.value.lock();
            if (guard.value.reason !== null) {
                return new EventSubscription(closedSubscriptionHandle());
            }
            id = guard.value.listeners.append(new Listener(closed.clone(), move(run)));
        }
        const weak = this.state.downgrade();
        const key = id;
        const handle = new SubscriptionHandle(
            move((): void => {
                detach(weak, key);
            }),
            closed,
        );
        return new EventSubscription(handle);
    }

    follow(source: NativeAbortSignal): void {
        const weak = this.state.downgrade();
        const link = source.listen(
            move((reason: string): void => {
                const target = weak.upgrade();
                if (target !== null) {
                    abort(target, reason);
                }
            }),
        );
        let guard = this.state.value.lock();
        guard.value.parents.push(new Parent(source, move(link)));
    }
}
