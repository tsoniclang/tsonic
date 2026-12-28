import { TimerHandle } from "./timers/tokens";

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

export function clearImmediate(immediate: Immediate): void {
    immediate.close();
}

export function clearInterval(timeout: Timeout): void {
    timeout.close();
}

export function clearTimeout(timeout: Timeout): void {
    timeout.close();
}

export function setImmediate(callback: owned<() => void>): Immediate {
    const handle = new TimerHandle(move(callback), 0, false, true);
    return new Immediate(move(handle));
}

export function setInterval(callback: owned<() => void>, milliseconds: uint32): Timeout {
    const handle = new TimerHandle(move(callback), milliseconds, true, false);
    return new Timeout(move(handle));
}

export function setTimeout(callback: owned<() => void>, milliseconds: uint32): Timeout {
    const handle = new TimerHandle(move(callback), milliseconds, false, false);
    return new Timeout(move(handle));
}
