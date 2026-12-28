import { Copyable } from "lang:capabilities";

export class PerformanceEntry implements Copyable {
    readonly name: string;
    readonly entryType: string;
    readonly startTime: float64;
    readonly duration: float64;
    readonly detail: string | null;

    constructor(
        name: string,
        entryType: string,
        startTime: float64,
        duration: float64,
        detail: string | null
    ) {
        this.name = name;
        this.entryType = entryType;
        this.startTime = startTime;
        this.duration = duration;
        this.detail = detail;
    }
}

export class MarkOptions {
    detail: string | null;

    constructor() {
        this.detail = null;
    }
}

export class MeasureOptions {
    startMark: string | null;
    endMark: string | null;
    start: float64 | null;
    end: float64 | null;
    duration: float64 | null;
    detail: string | null;

    constructor() {
        this.startMark = null;
        this.endMark = null;
        this.start = null;
        this.end = null;
        this.duration = null;
        this.detail = null;
    }
}

export class PerformanceObserverOptions {
    entryTypes: string[];
    buffered: boolean | null;

    constructor(entryTypes: string[]) {
        this.entryTypes = [...entryTypes];
        this.buffered = null;
    }
}

export class PerformanceObserverEntryList {
    private readonly entries: PerformanceEntry[];

    constructor(entries: owned<PerformanceEntry[]>) {
        this.entries = move(entries);
    }

    getEntries(): PerformanceEntry[] {
        let result: PerformanceEntry[] = [];
        result.reserve(this.entries.count);
        for (const entry of this.entries) {
            result.add(copy(entry));
        }
        return move(result);
    }

    getEntriesByType(entryType: string): PerformanceEntry[] {
        let result: PerformanceEntry[] = [];
        for (const entry of this.entries) {
            if (entry.entryType === entryType) {
                result.add(copy(entry));
            }
        }
        return move(result);
    }

    getEntriesByName(name: string, entryType: string | null): PerformanceEntry[] {
        let result: PerformanceEntry[] = [];
        for (const entry of this.entries) {
            if (entry.name === name && (entryType === null || entry.entryType === entryType)) {
                result.add(copy(entry));
            }
        }
        return move(result);
    }
}

export class EventLoopUtilization {
    readonly utilization: float64;
    readonly active: float64;
    readonly idle: float64;

    constructor(utilization: float64, active: float64, idle: float64) {
        this.utilization = utilization;
        this.active = active;
        this.idle = idle;
    }
}

export function validateMeasureOptions(options: MeasureOptions): void {
    if (options.startMark !== null && options.start !== null) {
        throw new Error(
            "ERR_INVALID_ARG_VALUE: MeasureOptions cannot set both startMark and start"
        );
    }
    if (options.endMark !== null && options.end !== null) {
        throw new Error(
            "ERR_INVALID_ARG_VALUE: MeasureOptions cannot set both endMark and end"
        );
    }
}
