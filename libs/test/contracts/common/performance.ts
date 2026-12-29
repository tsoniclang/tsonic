import { entries, nativeClear, nativeRecord, nativeTimeline, markTime, Observer, Entry } from "./performance/timeline";
import { Samples } from "./performance/samples";

function histogram(): void {
    let samples = new Samples();
    if (samples.mean() === samples.mean() || samples.percentile(99.0) !== 0.0) {
        throw new Error("empty");
    }
    samples.add(2047);
    samples.add(2049);
    if (samples.mean() !== 2048.0 || samples.stddev() !== 1.0) {
        throw new Error("moments");
    }
    if (samples.percentile(50.0) !== 2047.0 || samples.percentile(100.0) !== 2049.0) {
        throw new Error("rank");
    }
}

export function run(): void {
    histogram();
    const timeline = nativeTimeline();
    nativeRecord("alpha", "mark", 4.0, 0.0, "first");
    nativeRecord("alpha", "mark", 2.0, 0.0, "last");
    nativeRecord("beta", "mark", 2.0, 0.0, null);
    if (markTime(timeline, "alpha") !== 2.0) {
        throw new Error("latest");
    }
    const rows = entries(timeline, "mark", null);
    if (rows[0].detail !== "last" || rows[1].name !== "beta" || rows[2].detail !== "first") {
        throw new Error("order");
    }
    const observer = new Observer((batch: owned<Entry[]>): void => {
        throw new Error("stale delivery");
    });
    const types: string[] = ["mark"];
    observer.observe(types, true, true);
    nativeClear("mark", "alpha");
    if (entries(timeline, "mark", null).len() !== 1) {
        throw new Error("filter");
    }
    const records = observer.take();
    if (records.len() !== 3 || records[0].detail !== "first") {
        throw new Error("buffer");
    }
    nativeRecord("late", "mark", 5.0, 0.0, null);
    observer.disconnect();
    if (observer.take().len() !== 0) {
        throw new Error("disconnect");
    }
    nativeClear("mark", null);
}
