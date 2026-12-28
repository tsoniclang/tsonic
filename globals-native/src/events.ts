import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { List, Entry } from "common:events/list";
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
    readonly type: string;
    readonly item: DispatchItem;
    readonly signalLink: EventSubscription | null;

    constructor(type: string, item: owned<DispatchItem>, signalLink: owned<EventSubscription | null>) {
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
    entries: List<ListenerEntry>;

    constructor() { this.entries = new List<ListenerEntry>(); }
}

function closedSubscription(): EventSubscription {
    const handle = closedSubscriptionHandle();
    return new EventSubscription(handle);
}

function closeSubscriptionValue(subscription: EventSubscription): void {
    let current = copy(subscription);
    current.close();
}

function detachEntry(weak: Weak<Mutex<TargetState>>, id: uint64): void {
    const state = weak.upgrade();
    if (state === null) return;
    let removed: Shared<Entry<ListenerEntry>> | null = null;
    {
        using guard = state.value.lock();
        removed = guard.value.entries.remove(id);
    }
    if (removed === null) return;
    const link = copy(removed.value.handler.signalLink);
    if (link !== null) closeSubscriptionValue(link);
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
    let id: uint64 = 0;
    {
        using guard = state.value.lock();
        id = guard.value.entries.allocate();
    }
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
    const entry = new ListenerEntry(type, move(item), move(link));
    {
        using guard = state.value.lock();
        guard.value.entries.add(id, move(entry), false, false, 0);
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
            for (const entry of guard.value.entries.entries) {
                if (entry.value.handler.type === event.type) items.add(copy(entry.value.handler.item));
            }
        }
        const delivery = new Delivery(this, move(items));
        return event.deliver(delivery);
    }
}

export { EventSubscription } from "./subscriptions/handle";
