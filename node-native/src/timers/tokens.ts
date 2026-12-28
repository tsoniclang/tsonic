import { Registration } from "common:timers/handles";
import { NativeTimer } from "platform:timers/handles";
import {
    nativeSetTimeout, nativeSetInterval, nativeSetImmediate, nativeRefresh,
    nativeHasRef, nativeRef, nativeUnref, nativeCancel
} from "platform:timers";

export class TimerHandle {
    private readonly token: NativeTimer;
    private readonly life: Registration;

    constructor(callback: owned<() => void>, delay: uint32, repeat: boolean, immediate: boolean) {
        const life = new Registration();
        this.life = copy(life);
        const run = move((): void => { life.invoke(repeat, callback); });
        if (immediate) this.token = nativeSetImmediate(move(run));
        else if (repeat) this.token = nativeSetInterval(move(run), delay);
        else this.token = nativeSetTimeout(move(run), delay);
    }

    close(): void {
        if (this.life.cancel()) nativeCancel(this.token);
    }

    refresh(): void {
        if (!this.life.closed()) nativeRefresh(this.token);
    }

    ref(): void {
        if (!this.life.closed()) nativeRef(this.token);
    }

    unref(): void {
        if (!this.life.closed()) nativeUnref(this.token);
    }

    hasRef(): boolean { return !this.life.closed() && nativeHasRef(this.token); }
    isClosed(): boolean { return this.life.closed(); }
}
