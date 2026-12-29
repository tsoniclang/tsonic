import { AbortSignal } from "js:abort";
import { console } from "js:console";
import { ReadableStream, ReadableStreamDefaultController, ReadableStreamSource } from "js:streams";
import { setTimeout } from "js:timers";

export async function main(): Task<void> {
    let signal = AbortSignal.timeout(5);
    const subscription = signal.onAbort((): void => { console.log("aborted"); });
    if (subscription.isClosed()) throw new Error("signal not pending");
    let source = new ReadableStreamSource();
    source.start = async (controller: ReadableStreamDefaultController): Task<void> => {
        const done = controller.clone();
        setTimeout(move((): void => { done.close(); }), 100);
    };
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    const result = await reader.read();
    if (!result.done) throw new Error("unexpected input");
    reader.releaseLock();
    if ((signal.reason() ?? "") !== "TimeoutError") throw new Error("missing timeout");
    if (!subscription.isClosed()) throw new Error("listener still open");
    console.log("done");
}
