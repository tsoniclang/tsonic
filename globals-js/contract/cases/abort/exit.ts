import { AbortSignal } from "js:abort";
import { console } from "js:console";

export function main(): void {
    let signal = AbortSignal.timeout(60000);
    const subscription = signal.onAbort((): void => { console.log("unexpected timeout"); });
    if (signal.aborted() || subscription.isClosed()) throw new Error("signal not pending");
    console.log("done");
}
