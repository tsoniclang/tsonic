import { Mutex } from "lang:threads";
import { console } from "js:console";
import { performance, PerformanceObserver, PerformanceObserverEntryList, PerformanceObserverInit } from "js:performance";
import { ReadableStream, ReadableStreamSource, ReadableStreamDefaultController } from "js:streams";

function watch(done: ReadableStreamDefaultController): PerformanceObserver {
    const finish = copy(done);
    let observer = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
        const entries = list.getEntriesByType("mark");
        if (entries.count !== 1) throw new Error("unexpected delivery");
        console.log(entries[0].name);
        finish.close();
    }));
    let init = new PerformanceObserverInit();
    init.type = "mark";
    observer.observe(init);
    performance.mark("discarded");
    observer.disconnect();
    performance.mark("disconnected");
    observer.observe(init);
    performance.mark("resumed");
    return move(observer);
}

export async function main(): Task<void> {
    const owner = new Shared<Mutex<PerformanceObserver | null>>(new Mutex<PerformanceObserver | null>(null));
    const hold = copy(owner);
    let source = new ReadableStreamSource();
    source.start = move(async (controller: ReadableStreamDefaultController): Task<void> => {
        const observer = watch(controller);
        using guard = hold.value.lock();
        guard.value = move(observer);
    });
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    const result = await reader.read();
    if (!result.done) throw new Error("unexpected data");
    reader.releaseLock();
}
