import { Atomic } from "lang:threads";
import { EventEmitter, once } from "node:events";
import { PerformanceMarkOptions, PerformanceMeasureOptions, PerformanceObserver, PerformanceObserverEntryList, PerformanceObserverInit, performance } from "js:performance";
import { stdout } from "node:process";

function consumeObserverEntries(
    list: PerformanceObserverEntryList,
    score: Shared<Atomic<uint32>>,
    total: Shared<Atomic<uint32>>
): uint32 {
    const entries = list.getEntries();
    if (entries.count === 0) throw new Error("empty observer list");
    for (const entry of entries) {
        if (entry.entryType === "mark") {
            if (entry.name === "obs-a" && (entry.detail ?? "") === "one" && entry.duration === 0.0) {
                score.value.store(score.value.load() + 1);
            } else if (entry.name === "obs-b" && entry.detail === null && entry.duration === 0.0) {
                score.value.store(score.value.load() + 10);
            } else {
                throw new Error("observer mark entry");
            }
        } else if (entry.entryType === "measure") {
            if (entry.name === "obs-span" && entry.startTime === 10.0 && entry.duration === 5.0 && (entry.detail ?? "") === "fixed") {
                score.value.store(score.value.load() + 100);
            } else {
                throw new Error("observer measure entry");
            }
        } else {
            throw new Error("observer entry type");
        }
    }
    if (list.getEntriesByType("mark").count + list.getEntriesByType("measure").count !== entries.count ||
        list.getEntriesByName("obs-span", "measure").count !== list.getEntriesByName("obs-span").count ||
        list.getEntriesByName("absent").count !== 0) {
        throw new Error("observer queries");
    }
    const count = total.value.load() + entries.count;
    total.value.store(count);
    return count;
}

function emitObserverMarks(): void {
    let detail = new PerformanceMarkOptions();
    detail.detail = "one";
    performance.mark("obs-a", detail);
    performance.mark("obs-b");
    let measureOptions = new PerformanceMeasureOptions();
    measureOptions.start = 10.0;
    measureOptions.end = 15.0;
    measureOptions.detail = "fixed";
    performance.measure("obs-span", measureOptions);
}

function verifySilentFilters(): void {
    let silent = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
        throw new Error("unexpected observer callback");
    }));
    silent.observe(observation([]));
    performance.mark("ignored");
    if (silent.takeRecords().count !== 0) throw new Error("empty types");
    silent.observe(observation(["unavailable"]));
    performance.mark("still ignored");
    if (silent.takeRecords().count !== 0) throw new Error("unknown type");
    silent.observe(observation(["unavailable", "mark"]));
    performance.mark("selected");
    const selected = silent.takeRecords();
    if (selected.count !== 1 || selected[0].name !== "selected") throw new Error("mixed types");
    stdout().write("filters\n");
    silent.disconnect();
}

export async function main(): Task<void> {
    performance.clearMarks();
    performance.clearMeasures();

    const bus = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const observerLink = bus.weak();
    const sentinelLink = bus.weak();
    const scoreBox = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const totalBox = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const score = copy(scoreBox);
    const total = copy(totalBox);

    let observer = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
        const count = consumeObserverEntries(list, score, total);
        if (count > 3) throw new Error("observer duplicate entries");
        if (count === 3) {
            if (score.value.load() !== 111) throw new Error("observer missing entries");
            const live = observerLink.upgrade();
            if (live === null) throw new Error("observer weak link");
            if (!live.value.emit("batch", "ready")) throw new Error("observer waiter missing");
        }
    }));
    const delivered = once(bus.value, "batch");
    observer.observe(observation(["mark", "measure"]));
    emitObserverMarks();
    const ready = await move(delivered);
    if (ready !== "ready" || totalBox.value.load() !== 3) throw new Error("observer delivery");
    stdout().write("delivery\n");
    observer.disconnect();
    if (observer.takeRecords().count !== 0) throw new Error("disconnect records");
    let sentinel = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
        const entries = list.getEntriesByType("mark");
        if (entries.count !== 1 || entries[0].name !== "after" || entries[0].detail !== null) {
            throw new Error("sentinel entries");
        }
        const live = sentinelLink.upgrade();
        if (live === null) throw new Error("sentinel weak link");
        if (!live.value.emit("sentinel", "after")) throw new Error("sentinel waiter missing");
    }));
    const sentinelSignal = once(bus.value, "sentinel");
    sentinel.observe(observation(["mark"]));
    performance.mark("after");
    const after = await move(sentinelSignal);
    if (after !== "after" || totalBox.value.load() !== 3 || observer.takeRecords().count !== 0) {
        throw new Error("disconnect suppression");
    }
    sentinel.disconnect();
    stdout().write("disconnect\n");
    verifySilentFilters();
}

function observation(types: owned<string[]>): PerformanceObserverInit {
    let options = new PerformanceObserverInit();
    options.entryTypes = move(types);
    return move(options);
}
