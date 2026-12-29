import { performance, PerformanceEntry, PerformanceMarkOptions, PerformanceMeasureOptions } from "js:performance";
import { console } from "js:console";

function checkEntryAndMark(markName: string, sampleName: string, sampleType: string): PerformanceMarkOptions {
    const detail = new PerformanceEntry(sampleName, sampleType, 3.5, 2.25, "detail");
    if ((detail.detail ?? "") !== "detail") throw new Error("entry detail");
    const sample = new PerformanceEntry(sampleName, sampleType, 3.5, 2.25);
    if (sample.name !== sampleName || sample.entryType !== sampleType || sample.startTime !== 3.5 || sample.duration !== 2.25) throw new Error("unexpected PerformanceEntry");

    let markOptions = new PerformanceMarkOptions();
    markOptions.startTime = 12.5;
    markOptions.detail = "client-perf-mark-detail";
    if (markOptions.startTime !== 12.5 || (markOptions.detail ?? "") !== "client-perf-mark-detail") throw new Error("unexpected mark options");
    const mark = performance.mark(markName, markOptions);
    if (mark.name !== markName || mark.entryType !== "mark" || mark.startTime !== 12.5 || mark.duration !== 0.0) throw new Error("unexpected mark");

    return move(markOptions);
}

function checkMeasureAndEntries(markName: string, measureName: string): void {
    let measureOptions = new PerformanceMeasureOptions();
    measureOptions.start = 12.5;
    measureOptions.duration = 4.25;
    measureOptions.detail = "client-perf-measure-detail";
    if (measureOptions.start !== 12.5 || measureOptions.duration !== 4.25 || (measureOptions.detail ?? "") !== "client-perf-measure-detail") throw new Error("unexpected measure options");
    const explicitMeasure = performance.measure(measureName, measureOptions);
    if (explicitMeasure.name !== measureName || explicitMeasure.entryType !== "measure" || explicitMeasure.startTime !== 12.5 || explicitMeasure.duration !== 4.25) throw new Error("unexpected measure");

    const allEntries = performance.getEntries();
    let markCount = 0;
    let measureCount = 0;
    for (const entry of allEntries) {
        if (entry.name === markName) {
            if (entry.entryType !== "mark" || entry.startTime !== 12.5 || entry.duration !== 0.0) throw new Error("unexpected getEntries mark");
            markCount += 1;
        }
        if (entry.name === measureName) {
            if (entry.entryType !== "measure" || entry.startTime !== 12.5 || entry.duration !== 4.25) throw new Error("unexpected getEntries measure");
            measureCount += 1;
        }
    }
    if (markCount !== 1 || measureCount !== 1) throw new Error("unexpected getEntries counts");
    const byName = performance.getEntriesByName(markName);
    if (byName.len() !== 1 || byName[0].name !== markName || byName[0].entryType !== "mark" || byName[0].startTime !== 12.5 || byName[0].duration !== 0.0) throw new Error("unexpected getEntriesByName");
    const typeMarks = performance.getEntriesByType("mark");
    let typeMarkCount = 0;
    for (const entry of typeMarks) {
        if (entry.name === markName) {
            if (entry.entryType !== "mark" || entry.startTime !== 12.5 || entry.duration !== 0.0) throw new Error("unexpected getEntriesByType mark");
            typeMarkCount += 1;
        }
    }
    if (typeMarkCount !== 1) throw new Error("unexpected getEntriesByType mark count");
    const typeMeasures = performance.getEntriesByType("measure");
    let typeMeasureCount = 0;
    for (const entry of typeMeasures) {
        if (entry.name === measureName) {
            if (entry.entryType !== "measure" || entry.startTime !== 12.5 || entry.duration !== 4.25) throw new Error("unexpected getEntriesByType measure");
            typeMeasureCount += 1;
        }
    }
    if (typeMeasureCount !== 1) throw new Error("unexpected getEntriesByType measure count");
}

export function main(): void {
    const markName = "client-perf-mark";
    const measureName = "client-perf-measure";
    const defaultMeasureName = "client-perf-default-measure";
    const sampleName = "client-perf-entry";
    const sampleType = "client-perf-entry-type";
    performance.clearMarks(markName);
    performance.clearMeasures(measureName);
    performance.clearMeasures(defaultMeasureName);

    let markOptions = checkEntryAndMark(markName, sampleName, sampleType);
    checkMeasureAndEntries(markName, measureName);

    const defaultMeasure = performance.measure(defaultMeasureName);
    if (defaultMeasure.name !== defaultMeasureName || defaultMeasure.entryType !== "measure" || defaultMeasure.startTime < 0.0 || defaultMeasure.duration < 0.0) throw new Error("unexpected default measure");
    const defaultByName = performance.getEntriesByName(defaultMeasureName);
    if (defaultByName.len() !== 1 || defaultByName[0].name !== defaultMeasureName || defaultByName[0].entryType !== "measure") throw new Error("unexpected default measure lookup");
    performance.clearMarks(markName);
    performance.clearMeasures(measureName);
    if (performance.getEntriesByName(markName).len() !== 0 || performance.getEntriesByName(measureName).len() !== 0) {
        throw new Error("named clear failed");
    }
    if (performance.getEntriesByName(defaultMeasureName).len() !== 1) throw new Error("cleared an unrelated measure");
    performance.mark(markName, markOptions);
    performance.clearMarks();
    performance.clearMeasures();
    if (performance.getEntriesByName(markName).len() !== 0 || performance.getEntriesByName(defaultMeasureName).len() !== 0) {
        throw new Error("clear all failed");
    }
    console.log("performance client ok");
}
