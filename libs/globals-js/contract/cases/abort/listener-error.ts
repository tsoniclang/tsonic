import { AbortController } from "js:abort";
import { console } from "js:console";
import { ReadableStream } from "js:streams";

export async function main(): Task<void> {
    let controller = new AbortController();
    let signal = controller.signal.clone();
    const first = signal.onAbort((): void => { throw new Error("listener failure"); });
    const last = signal.onAbort((): void => { console.log("later listener"); });
    controller.abort();
    if (!first.isClosed() || !last.isClosed()) throw new Error("subscription open");
    console.log("returned");
    // Stay in main until the failed listener reaches the uncaught error path.
    const stream = new ReadableStream();
    const reader = stream.getReader();
    await reader.read();
    throw new Error("missing listener error");
}
