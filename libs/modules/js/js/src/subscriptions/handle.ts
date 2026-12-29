import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

// Typed subscription cleanup handle shared by event sources.

class CloseAction {
    readonly run: () => void;

    constructor(run: owned<() => void>) {
        this.run = move(run);
    }
}

export class SubscriptionHandle implements Clone {
    private readonly closed: Rc<Atomic<boolean>>;
    private readonly action: Rc<CloseAction>;

    constructor(close: owned<() => void>) {
        this.closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
        this.action = new Rc<CloseAction>(new CloseAction(move(close)));
    }

    constructor(close: owned<() => void>, closed: Rc<Atomic<boolean>>) {
        this.closed = closed.clone();
        this.action = new Rc<CloseAction>(new CloseAction(move(close)));
    }

    close(): void {
        if (this.closed.value.load()) {
            return;
        }
        this.closed.value.store(true);
        this.action.value.run();
    }

    isClosed(): boolean {
        return this.closed.value.load();
    }
}

export function closedSubscriptionHandle(): SubscriptionHandle {
    const handle = new SubscriptionHandle(move((): void => {}));
    handle.close();
    return move(handle);
}

export class EventSubscription implements Clone {
    private readonly handle: SubscriptionHandle;

    constructor(handle: SubscriptionHandle) {
        this.handle = handle.clone();
    }

    close(this: mut<EventSubscription>): void {
        this.handle.close();
    }

    isClosed(): boolean {
        return this.handle.isClosed();
    }
}
