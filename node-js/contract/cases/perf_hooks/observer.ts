import { Atomic } from "lang:threads";
import { EventEmitter, once } from "node:events";
import { MarkOptions, MeasureOptions, PerformanceObserver, PerformanceObserverEntryList, PerformanceObserverOptions, performance } from "node:perf_hooks";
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
        list.getEntriesByName("obs-span", "measure").count !== list.getEntriesByName("obs-span", null).count ||
        list.getEntriesByName("absent", null).count !== 0) {
        throw new Error("observer queries");
    }
    const count = total.value.load() + entries.count;
    total.value.store(count);
    return count;
}

function emitObserverMarks(): void {
    const perf = performance();
    let detail = new MarkOptions();
    detail.detail = "one";
    perf.mark("obs-a", detail);
    perf.mark("obs-b");
    let measureOptions = new MeasureOptions();
    measureOptions.start = 10.0;
    measureOptions.end = 15.0;
    measureOptions.detail = "fixed";
    perf.measure("obs-span", measureOptions);
}

function verifySilentFilters(): void {
    const perf = performance();
    const silent = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
        throw new Error("unexpected observer callback");
    }));
    silent.observe(new PerformanceObserverOptions([]));
    perf.mark("ignored");
    if (silent.takeRecords().count !== 0) throw new Error("empty types");
    silent.observe(new PerformanceObserverOptions(["unavailable"]));
    perf.mark("still ignored");
    if (silent.takeRecords().count !== 0) throw new Error("unknown type");
    silent.observe(new PerformanceObserverOptions(["unavailable", "mark"]));
    perf.mark("selected");
    const selected = silent.takeRecords();
    if (selected.count !== 1 || selected[0].name !== "selected") throw new Error("mixed types");
    stdout().write("filters\n");
    silent.disconnect();
}

export async function main(): Task<void> {
    const perf = performance();
    perf.clearMarks(null);
    perf.clearMeasures(null);

    const bus = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const observerLink = bus.weak();
    const sentinelLink = bus.weak();
    const scoreBox = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const totalBox = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const score = copy(scoreBox);
    const total = copy(totalBox);

    const observer = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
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
    observer.observe(new PerformanceObserverOptions(["mark", "measure"]));
    emitObserverMarks();
    const ready = await move(delivered);
    if (ready !== "ready" || totalBox.value.load() !== 3) throw new Error("observer delivery");
    stdout().write("delivery\n");
    observer.disconnect();
    if (observer.takeRecords().count !== 0) throw new Error("disconnect records");
    const sentinel = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
        const entries = list.getEntriesByType("mark");
        if (entries.count !== 1 || entries[0].name !== "after" || entries[0].detail !== null) {
            throw new Error("sentinel entries");
        }
        const live = sentinelLink.upgrade();
        if (live === null) throw new Error("sentinel weak link");
        if (!live.value.emit("sentinel", "after")) throw new Error("sentinel waiter missing");
    }));
    const sentinelSignal = once(bus.value, "sentinel");
    sentinel.observe(new PerformanceObserverOptions(["mark"]));
    perf.mark("after");
    const after = await move(sentinelSignal);
    if (after !== "after" || totalBox.value.load() !== 3 || observer.takeRecords().count !== 0) {
        throw new Error("disconnect suppression");
    }
    sentinel.disconnect();
    stdout().write("disconnect\n");
    verifySilentFilters();
}
