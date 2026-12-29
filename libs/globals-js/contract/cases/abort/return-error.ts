import { AbortController } from "js:abort";
import { console } from "js:console";

export function main(): void {
    let controller = new AbortController();
    let signal = controller.signal.clone();
    const token = signal.onAbort((): void => { throw new Error("listener failure"); });
    controller.abort();
    if (!token.isClosed()) throw new Error("subscription open");
    console.log("returned");
}
