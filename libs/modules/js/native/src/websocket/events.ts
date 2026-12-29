import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc, Weak } from "common:rc";
import { Clone } from "lang:capabilities";

import { EventSubscription, SubscriptionHandle, closedSubscriptionHandle } from "../subscriptions/handle";
import { reportError } from "../subscriptions/report";

export class WebSocketMessage {
    readonly data: string | uint8[];

    constructor(data: string) {
        this.data = data;
    }

    constructor(data: Slice<uint8>) {
        this.data = [...data];
    }
}

export class WebSocketCloseEvent {
    readonly code: int32;
    readonly reason: string;
    readonly wasClean: boolean;

    constructor(code: int32, reason: string, wasClean: boolean) {
        this.code = code;
        this.reason = reason;
        this.wasClean = wasClean;
    }
}

class Entry<T> {
    readonly handle: SubscriptionHandle;
    readonly call: (value: T) => void;

    constructor(handle: owned<SubscriptionHandle>, call: owned<(value: T) => void>) {
        this.handle = move(handle);
        this.call = move(call);
    }
}

class Group<T> {
    entries: Rc<Entry<T>>[];
    ended: boolean;
    constructor() {
        this.entries = [];
        this.ended = false;
    }
}

function remove<T>(weak: Weak<Mutex<Group<T>>>): Rc<Entry<T>> | null {
    const group = weak.upgrade();
    if (group === null) {
        return null;
    }
    let guard = group.value.lock();
    for (let i: uint32 = 0; i < guard.value.entries.len(); i += 1) {
        if (guard.value.entries[i].value.handle.isClosed()) {
            return guard.value.entries.remove(i);
        }
    }
    return null;
}

export class Listeners<T> implements Clone {
    private readonly group: Rc<Mutex<Group<T>>>;

    constructor() {
        this.group = new Rc<Mutex<Group<T>>>(new Mutex<Group<T>>(new Group<T>()));
    }

    add(call: owned<(value: T) => void>): EventSubscription {
        const weak = this.group.downgrade();
        const handle = new SubscriptionHandle(
            move((): void => {
                const removed = remove<T>(weak);
            }),
        );
        let guard = this.group.value.lock();
        if (guard.value.ended) {
            return new EventSubscription(closedSubscriptionHandle());
        }
        guard.value.entries.push(new Rc<Entry<T>>(new Entry<T>(handle.clone(), move(call))));
        return new EventSubscription(handle);
    }

    private snapshot(once: boolean): Weak<Entry<T>>[] {
        let guard = this.group.value.lock();
        if (once) {
            guard.value.ended = true;
        }
        let result: Weak<Entry<T>>[] = [];
        for (const entry of guard.value.entries) {
            result.push(entry.downgrade());
        }
        return move(result);
    }

    emit(value: T, once: boolean): void {
        for (const item of this.snapshot(once)) {
            const entry = item.upgrade();
            if (entry === null || entry.value.handle.isClosed()) {
                continue;
            }
            if (once) {
                entry.value.handle.close();
            }
            try {
                entry.value.call(value);
            } catch (error) {
                reportError(move(error));
            }
        }
    }

    private detach(): Rc<Entry<T>>[] {
        let guard = this.group.value.lock();
        guard.value.ended = true;
        return replace(guard.value.entries, []);
    }

    end(): void {
        for (const entry of this.detach()) {
            entry.value.handle.close();
        }
    }
}
