import { Wake } from "../tasks/completion";
export { Wake, Wake as NativeSignal } from "../tasks/completion";

export function nativeSignal(): Wake { return new Wake(); }
export function nativeWait(signal: Wake): Task<void> { return signal.wait(); }
export function nativeWake(signal: Wake): void { signal.wake(); }
