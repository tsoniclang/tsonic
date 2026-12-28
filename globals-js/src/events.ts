import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";

// Owns Event and EventTarget in pure Tsonic.
import { reportError } from "./subscriptions/report";
import { performance } from "./performance";
import type { AbortSignal } from "./abort";
import {
    EventSubscription,
    closedSubscriptionHandle,
    SubscriptionHandle
} from "./subscriptions/handle";

export class EventInit {
    bubbles: boolean | null;
    cancelable: boolean | null;
    composed: boolean | null;

    constructor() {
        this.bubbles = null;
        this.cancelable = null;
        this.composed = null;
    }
}

export class Event {
    readonly type: string;
    readonly bubbles: boolean;
    readonly cancelable: boolean;
    readonly composed: boolean;
    readonly timeStamp: float64;
    readonly isTrusted: boolean;
    private destination: EventTarget | null;
    private active: boolean;
    private prevented: boolean;
    private immediate: boolean;

    constructor(type: string) {
        this.type = type;
        this.bubbles = false;
        this.cancelable = false;
        this.composed = false;
        this.timeStamp = performance.now();
        this.isTrusted = false;
        this.destination = null;
        this.active = false;
        this.prevented = false;
        this.immediate = false;
    }

    constructor(type: string, init: EventInit) {
        this.type = type;
        this.bubbles = init.bubbles ?? false;
        this.cancelable = init.cancelable ?? false;
        this.composed = init.composed ?? false;
        this.timeStamp = performance.now();
        this.isTrusted = false;
        this.destination = null;
        this.active = false;
        this.prevented = false;
        this.immediate = false;
    }

    target(): EventTarget | null { return copy(this.destination); }

    currentTarget(): EventTarget | null {
        if (!this.active) return null;
        return copy(this.destination);
    }

    defaultPrevented(): boolean { return this.prevented; }

    preventDefault(this: mut<Event>): void {
        if (this.cancelable) this.prevented = true;
    }

    // There are no ancestors to visit on a standalone EventTarget.
    stopPropagation(this: mut<Event>): void {}

    stopImmediatePropagation(this: mut<Event>): void { this.immediate = true; }

    composedPath(): EventTarget[] {
        let result: EventTarget[] = [];
        const current = this.currentTarget();
        if (current !== null) result.add(move(current));
        return move(result);
    }

    deliver(this: mut<Event>, delivery: Delivery): boolean {
        if (this.active) throw new Error("ERR_EVENT_RECURSION: Event is already being dispatched");
        this.destination = copy(delivery.target);
        this.active = true;
        try {
            for (const item of delivery.items) {
                if (this.immediate) break;
                if (item.subscription.isClosed()) continue;
                if (item.once) closeSubscriptionValue(item.subscription);
                try {
                    item.callback.value.listener(this);
                } catch (error) {
                    reportError(move(error));
                }
            }
        } finally {
            this.active = false;
            this.immediate = false;
        }
        return !this.prevented;
    }
}

class Delivery {
    readonly target: EventTarget;
    readonly items: DispatchItem[];

    constructor(target: EventTarget, items: owned<DispatchItem[]>) {
        this.target = copy(target);
        this.items = move(items);
    }
}

export class AddEventListenerOptions {
    once: boolean | null;
    signal: AbortSignal | null;

    constructor() {
        this.once = null;
        this.signal = null;
    }
}

class ListenerCallback {
    readonly listener: (event: mut<Event>) => void;

    constructor(listener: owned<(event: mut<Event>) => void>) {
        this.listener = move(listener);
    }
}

class ListenerEntry {
    readonly id: uint32;
    readonly type: string;
    readonly item: DispatchItem;
    readonly signalLink: EventSubscription | null;

    constructor(id: uint32, type: string, item: owned<DispatchItem>, signalLink: owned<EventSubscription | null>) {
        this.id = id;
        this.type = type;
        this.item = move(item);
        this.signalLink = move(signalLink);
    }
}

class DispatchItem implements Copyable {
    readonly callback: Shared<ListenerCallback>;
    readonly once: boolean;
    readonly subscription: EventSubscription;

    constructor(
        callback: Shared<ListenerCallback>,
        once: boolean,
        subscription: EventSubscription
    ) {
        this.callback = copy(callback);
        this.once = once;
        this.subscription = copy(subscription);
    }
}

class TargetState {
    nextId: uint32;
    entries: ListenerEntry[];

    constructor() {
        let entries: ListenerEntry[] = [];
        this.nextId = 1;
        this.entries = move(entries);
    }
}

function closedSubscription(): EventSubscription {
    const handle = closedSubscriptionHandle();
    return new EventSubscription(handle);
}

function closeSubscriptionValue(subscription: EventSubscription): void {
    let current = copy(subscription);
    current.close();
}

function allocateId(state: Shared<Mutex<TargetState>>): uint32 {
    let id: uint32 = 0;
    {
        using guard = state.value.lock();
        id = guard.value.nextId;
        guard.value.nextId = guard.value.nextId + 1;
    }
    return id;
}

function detachEntry(weak: Weak<Mutex<TargetState>>, id: uint32): void {
    const state = weak.upgrade();
    if (state === null) return;
    let removed: ListenerEntry;
    {
        using guard = state.value.lock();
        let i: uint32 = 0;
        // Only this entry's first close can remove it.
        while (guard.value.entries[i].id !== id) i += 1;
        removed = guard.value.entries.remove(i);
    }
    if (removed.signalLink !== null) closeSubscriptionValue(removed.signalLink);
}

function addListener(
    state: Shared<Mutex<TargetState>>,
    type: string,
    listener: owned<(event: mut<Event>) => void>,
    once: boolean,
    signal: AbortSignal | null
): EventSubscription {
    if (signal !== null && signal.aborted()) {
        return closedSubscription();
    }
    const callback = new Shared<ListenerCallback>(new ListenerCallback(move(listener)));
    const id = allocateId(state);
    const entryId = id;
    const weakState = state.weak();
    const handle = new SubscriptionHandle(move((): void => {
        detachEntry(weakState, entryId);
    }));
    const subscription = new EventSubscription(handle);
    let link: EventSubscription | null = null;
    if (signal !== null) {
        let mutableSignal: AbortSignal = copy(signal);
        const eventHandle = copy(handle);
        const abortListener = move((): void => {
            eventHandle.close();
        });
        link = mutableSignal.onAbort(move(abortListener));
    }
    const item = new DispatchItem(callback, once, subscription);
    const entry = new ListenerEntry(id, type, move(item), move(link));
    {
        using guard = state.value.lock();
        guard.value.entries.add(move(entry));
    }
    return move(subscription);
}

export class EventTarget implements Copyable {
    private readonly state: Shared<Mutex<TargetState>>;

    constructor() {
        this.state = new Shared<Mutex<TargetState>>(
            new Mutex<TargetState>(new TargetState())
        );
    }

    addEventListener(
        this: mut<EventTarget>,
        type: string,
        listener: owned<(event: mut<Event>) => void>
    ): EventSubscription {
        return addListener(this.state, type, move(listener), false, null);
    }

    addEventListener(
        this: mut<EventTarget>,
        type: string,
        listener: owned<(event: mut<Event>) => void>,
        options: AddEventListenerOptions
    ): EventSubscription {
        const once = options.once ?? false;
        return addListener(this.state, type, move(listener), once, options.signal);
    }

    dispatchEvent(this: mut<EventTarget>, event: mut<Event>): boolean {
        let items: DispatchItem[] = [];
        {
            using guard = this.state.value.lock();
            let i: uint32 = 0;
            while (i < guard.value.entries.count) {
                if (guard.value.entries[i].type === event.type) {
                    items.add(copy(guard.value.entries[i].item));
                }
                i += 1;
            }
        }
        const delivery = new Delivery(this, move(items));
        return event.deliver(delivery);
    }
}

export { EventSubscription } from "./subscriptions/handle";
