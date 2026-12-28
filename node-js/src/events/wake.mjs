// Each wait gets one promise. The Tsonic owner decides which wait to signal
// and coalesces signals that arrive before a wait begins.
export class NativeSignal {
    #pending = Promise.withResolvers();
    wait() { return this.#pending.promise; }
    settle() { this.#pending.resolve(); }
}

export function nativeSignal() { return new NativeSignal(); }
export function nativeWait(handle) { return handle.wait(); }
export function nativeWake(handle) { handle.settle(); }
