// One operation owns one wait. The loop always resumes it on this thread.
export declare class NativeSignal implements ImplicitlyCopyable {
    private constructor();
}

export declare function nativeSignal(): NativeSignal;
export declare function nativeWait(signal: NativeSignal): Task<void>;
export declare function nativeWake(signal: NativeSignal): void;

class WakeState {
    signaled: boolean;
    pendingId: uint64;
    pendingHandle: NativeSignal | null;
    nextId: uint64;

    constructor() {
        this.signaled = false;
        this.pendingId = 0;
        this.pendingHandle = null;
        this.nextId = 0;
    }
}

class WakeGuard {
    private readonly state: Weak<Mutex<WakeState>>;
    private readonly id: uint64;
    private readonly handle: NativeSignal;

    constructor(state: Weak<Mutex<WakeState>>, id: uint64, handle: NativeSignal) {
        this.state = copy(state);
        this.id = id;
        this.handle = handle;
    }

    @drop
    release(this: mut<WakeGuard>): void {
        const live = this.state.upgrade();
        if (live !== null) {
            try {
                using guard = live.value.lock();
                if (guard.value.pendingId === this.id) {
                    guard.value.pendingId = 0;
                    guard.value.pendingHandle = null;
                }
            } catch {
            }
        }
        nativeWake(this.handle);
    }
}

export class Wake implements Copyable {
    private readonly state: Shared<Mutex<WakeState>>;

    constructor() {
        this.state = new Shared<Mutex<WakeState>>(new Mutex<WakeState>(new WakeState()));
    }

    async wait(): Task<void> {
        const state = copy(this.state);
        let pendingId: uint64 = 0;
        let handle: NativeSignal;
        {
            using guard = state.value.lock();
            if (guard.value.pendingHandle !== null) {
                throw new Error("ERR_INVALID_STATE: A wake wait is already outstanding");
            }
            if (guard.value.signaled) {
                guard.value.signaled = false;
                return;
            }
            pendingId = guard.value.nextId + 1;
            guard.value.nextId = pendingId;
            handle = nativeSignal();
            guard.value.pendingId = pendingId;
            guard.value.pendingHandle = handle;
        }
        const attempt = new WakeGuard(state.weak(), pendingId, handle);
        await nativeWait(handle);
    }

    wake(): void {
        const state = copy(this.state);
        let target: NativeSignal | null = null;
        {
            using guard = state.value.lock();
            const pending = guard.value.pendingHandle;
            if (pending === null) {
                guard.value.signaled = true;
            } else {
                target = pending;
                guard.value.pendingId = 0;
                guard.value.pendingHandle = null;
            }
        }
        if (target !== null) {
            nativeWake(target);
        }
    }
}
