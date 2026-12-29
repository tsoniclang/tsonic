import { Map } from "common:collections";
import { environmentSnapshot } from "../process/environment";
import type { WorkerCreateOptions, WorkerLimits } from "./native";

export class ResourceLimits {
    maxOldGenerationSizeMb: uint32 | null;
    maxYoungGenerationSizeMb: uint32 | null;
    codeRangeSizeMb: uint32 | null;
    stackSizeMb: uint32 | null;

    constructor() {
        this.maxOldGenerationSizeMb = null;
        this.maxYoungGenerationSizeMb = null;
        this.codeRangeSizeMb = null;
        this.stackSizeMb = null;
    }
}

export class WorkerOptions {
    execArgv: string[] | null;
    env: Map<string, string> | null;
    argv: string[] | null;
    resourceLimits: ResourceLimits | null;
    stdin: boolean | null;
    stdout: boolean | null;
    stderr: boolean | null;
    workerData: string | uint8[] | null;
    name: string | null;

    constructor() {
        this.execArgv = null;
        this.env = null;
        this.argv = null;
        this.resourceLimits = null;
        this.stdin = null;
        this.stdout = null;
        this.stderr = null;
        this.workerData = null;
        this.name = null;
    }
}

export function prepareWorkerOptions(options: WorkerOptions): WorkerCreateOptions {
    let maxOldGenerationSizeMb: uint32 | null = null;
    let maxYoungGenerationSizeMb: uint32 | null = null;
    let codeRangeSizeMb: uint32 | null = null;
    let stackSizeMb: uint32 | null = null;
    if (options.resourceLimits !== null) {
        maxOldGenerationSizeMb = options.resourceLimits.maxOldGenerationSizeMb;
        maxYoungGenerationSizeMb = options.resourceLimits.maxYoungGenerationSizeMb;
        codeRangeSizeMb = options.resourceLimits.codeRangeSizeMb;
        stackSizeMb = options.resourceLimits.stackSizeMb;
    }

    return {
        env: environmentSnapshot(options.env),
        maxOldGenerationSizeMb: maxOldGenerationSizeMb,
        maxYoungGenerationSizeMb: maxYoungGenerationSizeMb,
        codeRangeSizeMb: codeRangeSizeMb,
        stackSizeMb: stackSizeMb,
        stdin: options.stdin,
        stdout: options.stdout,
        stderr: options.stderr,
        name: options.name,
    };
}

function nullableUint32(value: float64 | null): uint32 | null {
    if (value === null) {
        return null;
    }
    if (!(value >= 0.0 && value <= 4294967295.0)) {
        return null;
    }
    const converted = uint32(value);
    if (float64(converted) !== value) {
        return null;
    }
    return converted;
}

export function resourceLimitsFromValues(values: WorkerLimits): ResourceLimits {
    let limits = new ResourceLimits();
    limits.maxOldGenerationSizeMb = nullableUint32(values.maxOldGenerationSizeMb);
    limits.maxYoungGenerationSizeMb = nullableUint32(values.maxYoungGenerationSizeMb);
    limits.codeRangeSizeMb = nullableUint32(values.codeRangeSizeMb);
    limits.stackSizeMb = nullableUint32(values.stackSizeMb);
    return move(limits);
}
