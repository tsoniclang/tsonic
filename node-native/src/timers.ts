import type { TimeoutHandle, ImmediateHandle } from "./timers/tokens";

declare function setTimeoutNative(callback: owned<() => void>, delay: uint32, repeat: boolean): TimeoutHandle;
declare function setImmediateNative(callback: owned<() => void>): ImmediateHandle;
declare function clearTimeoutNative(timer: TimeoutHandle): void;
declare function clearImmediateNative(immediate: ImmediateHandle): void;
declare function refreshNativeTimer(timer: TimeoutHandle): void;
declare function refTimeoutNative(timer: TimeoutHandle): void;
declare function unrefTimeoutNative(timer: TimeoutHandle): void;
declare function hasRefTimeoutNative(timer: TimeoutHandle): boolean;
declare function isClosedTimeoutNative(timer: TimeoutHandle): boolean;
declare function refImmediateNative(immediate: ImmediateHandle): void;
declare function unrefImmediateNative(immediate: ImmediateHandle): void;
declare function hasRefImmediateNative(immediate: ImmediateHandle): boolean;
declare function isClosedImmediateNative(immediate: ImmediateHandle): boolean;

export class Timeout {
    private readonly handle: TimeoutHandle;

    constructor(handle: owned<TimeoutHandle>) {
        this.handle = move(handle);
    }

    close(): void {
        if (isClosedTimeoutNative(this.handle)) {
            return;
        }
        clearTimeoutNative(this.handle);
    }

    refresh(): void {
        if (!isClosedTimeoutNative(this.handle)) refreshNativeTimer(this.handle);
    }

    ref(): void {
        if (!isClosedTimeoutNative(this.handle)) {
            refTimeoutNative(this.handle);
        }
    }

    unref(): void {
        if (!isClosedTimeoutNative(this.handle)) {
            unrefTimeoutNative(this.handle);
        }
    }

    hasRef(): boolean {
        if (isClosedTimeoutNative(this.handle)) {
            return false;
        }
        return hasRefTimeoutNative(this.handle);
    }

    isClosed(): boolean {
        return isClosedTimeoutNative(this.handle);
    }
}

export class Immediate {
    private readonly handle: ImmediateHandle;

    constructor(handle: owned<ImmediateHandle>) {
        this.handle = move(handle);
    }

    close(): void {
        if (isClosedImmediateNative(this.handle)) {
            return;
        }
        clearImmediateNative(this.handle);
    }

    ref(): void {
        if (!isClosedImmediateNative(this.handle)) {
            refImmediateNative(this.handle);
        }
    }

    unref(): void {
        if (!isClosedImmediateNative(this.handle)) {
            unrefImmediateNative(this.handle);
        }
    }

    hasRef(): boolean {
        if (isClosedImmediateNative(this.handle)) {
            return false;
        }
        return hasRefImmediateNative(this.handle);
    }

    isClosed(): boolean {
        return isClosedImmediateNative(this.handle);
    }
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
    const handle = setImmediateNative(move(callback));
    return new Immediate(move(handle));
}

export function setInterval(callback: owned<() => void>, milliseconds: uint32): Timeout {
    const handle = setTimeoutNative(move(callback), milliseconds, true);
    return new Timeout(move(handle));
}

export function setTimeout(callback: owned<() => void>, milliseconds: uint32): Timeout {
    const handle = setTimeoutNative(move(callback), milliseconds, false);
    return new Timeout(move(handle));
}
