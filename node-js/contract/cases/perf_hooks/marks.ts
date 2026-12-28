import { MarkOptions, performance } from "node:perf_hooks";
import { stdout } from "node:process";

function finite(value: float64): boolean {
    return value >= 0.0 && value <= 1.7976931348623157e308;
}

export function main(): void {
    const perf = performance();
    perf.clearMarks(null);
    perf.clearMeasures(null);

    const first = perf.mark("alpha");
    const runtimeType = first.entryType;
    if (perf.getEntriesByType(runtimeType).count !== 1) throw new Error("runtime entry type");
    if (first.name !== "alpha" || first.entryType !== "mark" || first.duration !== 0.0 || first.detail !== null || !finite(first.startTime)) {
        throw new Error("mark basics");
    }
    const second = perf.mark("beta");
    if (!finite(second.startTime) || second.startTime < first.startTime) {
        throw new Error("mark monotonic");
    }
    let options = new MarkOptions();
    options.detail = "alpha detail";
    const detailed = perf.mark("alpha", options);
    if ((detailed.detail ?? "") !== "alpha detail" || detailed.duration !== 0.0 || detailed.startTime < second.startTime) {
        throw new Error("mark detail");
    }
    options.detail = "changed";
    if ((detailed.detail ?? "") !== "alpha detail") throw new Error("mark detail owned");
    stdout().write("marks\n");

    const alpha = perf.getEntriesByName("alpha", "mark");
    if (alpha.count !== 2 || alpha[0].startTime !== first.startTime || alpha[1].startTime !== detailed.startTime || alpha[0].detail !== null || (alpha[1].detail ?? "") !== "alpha detail") {
        throw new Error("name query");
    }
    const beta = perf.getEntriesByName("beta", null);
    if (beta.count !== 1 || beta[0].startTime !== second.startTime || beta[0].detail !== null) {
        throw new Error("null type query");
    }
    const allMarks = perf.getEntriesByType("mark");
    if (allMarks.count !== 3 || perf.getEntriesByType("measure").count !== 0 || perf.getEntries().count !== 3) {
        throw new Error("type query");
    }
    stdout().write("query\n");

    const extra = perf.mark("drop", new MarkOptions());
    if (extra.name !== "drop" || extra.entryType !== "mark" || extra.detail !== null || extra.duration !== 0.0) {
        throw new Error("default mark options");
    }
    perf.mark("keep");
    perf.clearMarks("drop");
    if (perf.getEntriesByName("drop", null).count !== 0 || perf.getEntriesByName("keep", "mark").count !== 1) {
        throw new Error("clear by name");
    }
    perf.clearMarks(null);
    if (perf.getEntriesByType("mark").count !== 0) throw new Error("clear marks");
    stdout().write("clear\n");
}
