import { Clone } from "lang:capabilities";
import { TimerHandle } from "common:timers";

export class Timer implements Clone {
    private readonly handle: TimerHandle;

    constructor(handle: owned<TimerHandle>) {
        this.handle = move(handle);
    }

    cancel(): void {
        this.handle.close();
    }
    refresh(): void {
        this.handle.refresh();
    }
    hasRef(): boolean {
        return this.handle.hasRef();
    }
    ref(): void {
        this.handle.ref();
    }
    unref(): void {
        this.handle.unref();
    }
    isClosed(): boolean {
        return this.handle.isClosed();
    }
    cancelled(): boolean {
        return this.handle.cancelled();
    }
}
