import { Copyable } from "lang:capabilities";
import { Atomic } from "lang:threads";

// Typed subscription cleanup handle shared by event sources.

class CloseAction {
    readonly run: () => void;

    constructor(run: owned<() => void>) {
        this.run = move(run);
    }
}

export class SubscriptionHandle implements Copyable {
    private readonly closed: Shared<Atomic<boolean>>;
    private readonly action: Shared<CloseAction>;

    constructor(close: owned<() => void>) {
        this.closed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
        this.action = new Shared<CloseAction>(new CloseAction(move(close)));
    }

    constructor(close: owned<() => void>, closed: Shared<Atomic<boolean>>) {
        this.closed = copy(closed);
        this.action = new Shared<CloseAction>(new CloseAction(move(close)));
    }

    close(): void {
        if (this.closed.value.load()) return;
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

export class EventSubscription implements Copyable {
    private readonly handle: SubscriptionHandle;

    constructor(handle: SubscriptionHandle) {
        this.handle = copy(handle);
    }

    close(this: mut<EventSubscription>): void {
        this.handle.close();
    }

    isClosed(): boolean {
        return this.handle.isClosed();
    }
}
