import { AbortController, console } from "js:globals";

export function main(): void {
    let controller = new AbortController();
    let signal = copy(controller.signal);
    const token = signal.onAbort((): void => { throw new Error("listener failure"); });
    controller.abort();
    if (!token.isClosed()) throw new Error("subscription open");
    console.log("returned");
}
