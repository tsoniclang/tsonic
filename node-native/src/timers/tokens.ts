import { TimerHandle } from "common:timers";

export class Timeout {
    private readonly handle: TimerHandle;

    constructor(handle: owned<TimerHandle>) {
        this.handle = move(handle);
    }

    close(): void { this.handle.close(); }
    refresh(): void { this.handle.refresh(); }
    ref(): void { this.handle.ref(); }
    unref(): void { this.handle.unref(); }
    hasRef(): boolean { return this.handle.hasRef(); }
    isClosed(): boolean { return this.handle.isClosed(); }
}

export class Immediate {
    private readonly handle: TimerHandle;

    constructor(handle: owned<TimerHandle>) {
        this.handle = move(handle);
    }

    close(): void { this.handle.close(); }
    ref(): void { this.handle.ref(); }
    unref(): void { this.handle.unref(); }
    hasRef(): boolean { return this.handle.hasRef(); }
    isClosed(): boolean { return this.handle.isClosed(); }
}
