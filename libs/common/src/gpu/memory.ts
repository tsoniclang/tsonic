import { startsWith } from "../text";
import { Copy, Plain } from "lang:capabilities";
import type { NativeBuffer, NativeQueue, Properties } from "platform:gpu";
import { deviceCount, openQueue, properties, canReach, capacity } from "platform:gpu";
import { Triple } from "./shape";

export type { NativeQueue } from "platform:gpu";

export class Limits implements Copy {
    readonly groups: Triple;
    readonly threads: Triple;
    readonly threadsPerGroup: uint32;
    readonly sharedBytes: uint32;
    readonly memoryBytes: uint64;

    constructor(adapter: Properties) {
        this.groups = new Triple(adapter.groupsX, adapter.groupsY, adapter.groupsZ);
        this.threads = new Triple(adapter.threadsX, adapter.threadsY, adapter.threadsZ);
        this.threadsPerGroup = adapter.threadsPerGroup;
        this.sharedBytes = adapter.sharedBytes;
        this.memoryBytes = adapter.memoryBytes;
    }
}

export function firstQueue(): NativeQueue | null {
    if (deviceCount() === 0) {
        return null;
    }
    return openQueue(0);
}

export function allQueues(): NativeQueue[] {
    const count = deviceCount();
    let queues: NativeQueue[] = [];
    queues.reserve(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        queues.push(openQueue(i));
    }
    return move(queues);
}

export function newQueue(queue: NativeQueue): NativeQueue {
    return openQueue(properties(queue).device);
}

export function deviceLimits(queue: NativeQueue): Limits {
    return new Limits(properties(queue));
}

function bfloat(adapter: Properties): boolean {
    if (adapter.api === "cuda") {
        return adapter.major >= 8;
    }
    if (adapter.api !== "hip") {
        return false;
    }
    const arch = adapter.architecture;
    return (
        arch === "gfx908" ||
        arch === "gfx90a" ||
        arch.startsWith("gfx94") ||
        arch.startsWith("gfx95") ||
        arch.startsWith("gfx12")
    );
}

export function supports(queue: NativeQueue, feature: string): boolean {
    if (feature === "reach") {
        const count = deviceCount();
        const own = properties(queue).device;
        for (let i: uint32 = 0; i < count; i += 1) {
            if (i !== own && canReach(queue, i)) {
                return true;
            }
        }
        return false;
    }
    const adapter = properties(queue);
    const cuda = adapter.api === "cuda";
    const hip = adapter.api === "hip";
    const metal = adapter.api === "metal";
    if (feature === "native:nvidia" || feature === "timing") {
        return cuda;
    }
    if (feature === "native:amd") {
        return hip;
    }
    if (feature === "native:apple") {
        return metal;
    }
    if (feature === "bfloat16") {
        return bfloat(adapter);
    }
    if (feature === "int64" || feature === "float16" || feature === "waves") {
        return cuda || hip || metal;
    }
    if (
        feature === "float64" ||
        feature === "atomic64" ||
        feature === "atomicFloat" ||
        feature === "print" ||
        feature === "recording"
    ) {
        return cuda || hip;
    }
    return false;
}

export function tileSize<T extends Plain>(limits: Limits, buffer: NativeBuffer<T>): uint32 {
    const slots = capacity<T>(buffer, limits.sharedBytes);
    let lanes: uint32 = 1;
    while (lanes < 128 && lanes * 2 <= slots && lanes * 2 <= limits.threads.x && lanes * 2 <= limits.threadsPerGroup) {
        lanes *= 2;
    }
    return lanes;
}
