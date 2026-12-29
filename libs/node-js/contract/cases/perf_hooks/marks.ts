import { PerformanceMarkOptions, performance } from "js:performance";
import { stdout } from "node:process";

function finite(value: float64): boolean {
    return value >= 0.0 && value <= 1.7976931348623157e308;
}

export function main(): void {
    performance.clearMarks();
    performance.clearMeasures();

    const first = performance.mark("alpha");
    const runtimeType = first.entryType;
    if (performance.getEntriesByType(runtimeType).len() !== 1) throw new Error("runtime entry type");
    if (first.name !== "alpha" || first.entryType !== "mark" || first.duration !== 0.0 || first.detail !== null || !finite(first.startTime)) {
        throw new Error("mark basics");
    }
    const second = performance.mark("beta");
    if (!finite(second.startTime) || second.startTime < first.startTime) {
        throw new Error("mark monotonic");
    }
    let options = new PerformanceMarkOptions();
    options.detail = "alpha detail";
    const detailed = performance.mark("alpha", options);
    if ((detailed.detail ?? "") !== "alpha detail" || detailed.duration !== 0.0 || detailed.startTime < second.startTime) {
        throw new Error("mark detail");
    }
    options.detail = "changed";
    if ((detailed.detail ?? "") !== "alpha detail") throw new Error("mark detail owned");
    stdout().write("marks\n");

    const alpha = performance.getEntriesByName("alpha", "mark");
    if (alpha.len() !== 2 || alpha[0].startTime !== first.startTime || alpha[1].startTime !== detailed.startTime || alpha[0].detail !== null || (alpha[1].detail ?? "") !== "alpha detail") {
        throw new Error("name query");
    }
    const beta = performance.getEntriesByName("beta");
    if (beta.len() !== 1 || beta[0].startTime !== second.startTime || beta[0].detail !== null) {
        throw new Error("null type query");
    }
    const allMarks = performance.getEntriesByType("mark");
    if (allMarks.len() !== 3 || performance.getEntriesByType("measure").len() !== 0 || performance.getEntries().len() !== 3) {
        throw new Error("type query");
    }
    stdout().write("query\n");

    const extra = performance.mark("drop", new PerformanceMarkOptions());
    if (extra.name !== "drop" || extra.entryType !== "mark" || extra.detail !== null || extra.duration !== 0.0) {
        throw new Error("default mark options");
    }
    performance.mark("keep");
    performance.clearMarks("drop");
    if (performance.getEntriesByName("drop").len() !== 0 || performance.getEntriesByName("keep", "mark").len() !== 1) {
        throw new Error("clear by name");
    }
    performance.clearMarks();
    if (performance.getEntriesByType("mark").len() !== 0) throw new Error("clear marks");
    stdout().write("clear\n");
}
