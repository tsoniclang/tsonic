import {
    setTimeout,
    setInterval,
    setImmediate,
    queueMicrotask,
    console,
    ReadableStream,
    ReadableStreamSource,
    ReadableStreamDefaultController
} from "js:globals";
export async function main(): Task<void> {
    const interval = setInterval((): void => { console.log("unexpected interval"); }, 0);
    interval.refresh();
    interval.cancel();
    interval.cancel();
    interval.refresh();
    if (!interval.cancelled()) throw new Error("interval");
    const timer = setTimeout((): void => { console.log("unexpected timeout"); }, 0);
    timer.unref();
    if (timer.hasRef()) throw new Error("unref");
    timer.ref();
    if (!timer.hasRef()) throw new Error("ref");
    timer.cancel();
    timer.cancel();
    const skip = setImmediate((): void => { console.log("unexpected immediate"); });
    skip.cancel();
    if (skip.hasRef() || interval.hasRef() || timer.hasRef()) throw new Error("cleared reference");
    const large = setTimeout((): void => { console.log("early"); }, 2147483648);
    if (!large.hasRef()) throw new Error("large timer");
    large.cancel();
    if (!large.cancelled()) throw new Error("cancel large");
    let source = new ReadableStreamSource();
    source.start = move(async (controller: ReadableStreamDefaultController): Task<void> => {
        const immediate = copy(controller);
        const micro = copy(controller);
        setImmediate(move((): void => { immediate.enqueue([1]); }));
        queueMicrotask(move((): void => { micro.enqueue([2]); }));
    });
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    const first = await reader.read();
    const second = await reader.read();
    if (first.value === null || second.value === null) throw new Error("delivery");
    if (first.value[0] + second.value[0] !== 3) throw new Error("duplicate");
    await reader.cancel("done");
    reader.releaseLock();
    console.log("delivered");
}
