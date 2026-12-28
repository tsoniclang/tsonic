import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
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
    entries: Shared<Entry<T>>[];
    ended: boolean;
    constructor() {
        this.entries = [];
        this.ended = false;
    }
}

function remove<T>(weak: Weak<Mutex<Group<T>>>): Shared<Entry<T>> | null {
    const group = weak.upgrade();
    if (group === null) return null;
    using guard = group.value.lock();
    for (let i: uint32 = 0; i < guard.value.entries.count; i += 1) {
        if (guard.value.entries[i].value.handle.isClosed()) return guard.value.entries.remove(i);
    }
    return null;
}

export class Listeners<T> implements Copyable {
    private readonly group: Shared<Mutex<Group<T>>>;

    constructor() { this.group = new Shared<Mutex<Group<T>>>(new Mutex<Group<T>>(new Group<T>())); }

    add(call: owned<(value: T) => void>): EventSubscription {
        const weak = this.group.weak();
        const handle = new SubscriptionHandle(move((): void => {
            const removed = remove<T>(weak);
        }));
        using guard = this.group.value.lock();
        if (guard.value.ended) return new EventSubscription(closedSubscriptionHandle());
        guard.value.entries.add(new Shared<Entry<T>>(new Entry<T>(copy(handle), move(call))));
        return new EventSubscription(handle);
    }

    private snapshot(once: boolean): Weak<Entry<T>>[] {
        using guard = this.group.value.lock();
        if (once) guard.value.ended = true;
        let result: Weak<Entry<T>>[] = [];
        for (const entry of guard.value.entries) result.add(entry.weak());
        return move(result);
    }

    emit(value: T, once: boolean): void {
        for (const item of this.snapshot(once)) {
            const entry = item.upgrade();
            if (entry === null || entry.value.handle.isClosed()) continue;
            if (once) entry.value.handle.close();
            try { entry.value.call(value); }
            catch (error) { reportError(move(error)); }
        }
    }

    private detach(): Shared<Entry<T>>[] {
        using guard = this.group.value.lock();
        guard.value.ended = true;
        return replace(guard.value.entries, []);
    }

    end(): void {
        for (const entry of this.detach()) entry.value.handle.close();
    }
}
