import { attr, native } from "lang:attributes";
import { Copy, Plain, ThreadBound } from "lang:capabilities";

// Launch and view overlap checks require opaque identities. No device can supply one.
attr(native({ category: "handle", identity: true }));
export declare class NativeQueue implements Copy, ThreadBound {}

attr(native({ category: "handle", identity: true }));
export declare class Allocation implements Copy, ThreadBound {}

export class NativeBuffer<T extends Plain> implements Copy, ThreadBound {
    private constructor() {
        throw new Error("There is no GPU device");
    }
}

export class NativeRoom<T extends Plain> implements Copy, ThreadBound {
    private constructor() {
        throw new Error("There is no GPU device");
    }
}

export class Point implements Copy, ThreadBound {
    private constructor() {
        throw new Error("There is no GPU device");
    }
}

export class Graph implements Copy, ThreadBound {
    private constructor() {
        throw new Error("There is no GPU device");
    }
}

export class Pin<T extends Plain> implements ThreadBound {
    private constructor() {
        throw new Error("There is no GPU device");
    }
}

export class Entries implements ThreadBound {
    private constructor() {
        throw new Error("There is no GPU device");
    }
}

export class Pending {
    private constructor() {
        throw new Error("There is no GPU device");
    }
}

export class Completion {
    private constructor() {
        throw new Error("There is no GPU device");
    }
}

export type Claim = { entries: Entries; wait: Pending };

export type Properties = {
    device: uint32;
    api: string;
    architecture: string;
    major: uint32;
    groupsX: uint32;
    groupsY: uint32;
    groupsZ: uint32;
    threadsX: uint32;
    threadsY: uint32;
    threadsZ: uint32;
    threadsPerGroup: uint32;
    sharedBytes: uint32;
    memoryBytes: uint64;
};

export type ViewRange = { home: NativeQueue; allocation: Allocation; start: uint32; count: uint32 };
export type PointInfo = { device: uint32; timed: boolean };
export type Observation = { code: uint32; place: string; stamp: uint64 | null };

export function deviceCount(): uint32 {
    return 0;
}

export function openQueue(index: uint32): NativeQueue {
    throw new Error("There is no GPU device");
}

export function properties(queue: NativeQueue): Properties {
    throw new Error("There is no GPU device");
}

export function canReach(queue: NativeQueue, peer: uint32): boolean {
    throw new Error("There is no GPU device");
}

export function capacity<T extends Plain>(buffer: NativeBuffer<T>, bytes: uint32): uint32 {
    throw new Error("There is no GPU device");
}

export function room<T extends Plain>(count: uint32): NativeRoom<T> {
    throw new Error("There is no GPU device");
}

export function subview<T extends Plain>(buffer: NativeBuffer<T>, start: uint32, count: uint32): NativeBuffer<T> {
    throw new Error("There is no GPU device");
}

export function allocate<T extends Plain>(queue: NativeQueue, count: uint32): NativeBuffer<T> {
    throw new Error("There is no GPU device");
}

export function zero<T extends Plain>(buffer: NativeBuffer<T>): void {
    throw new Error("There is no GPU device");
}

export function snapshot<T extends Plain>(queue: NativeQueue, values: Slice<T>): Pin<T> {
    throw new Error("There is no GPU device");
}

export function sendPin<T extends Plain>(queue: NativeQueue, buffer: NativeBuffer<T>, data: Pin<T>): void {
    throw new Error("There is no GPU device");
}

export function readPin<T extends Plain>(buffer: NativeBuffer<T>, data: Pin<T>): void {
    throw new Error("There is no GPU device");
}

export function pin<T extends Plain>(queue: NativeQueue, count: uint32, clear: boolean): Pin<T> {
    throw new Error("There is no GPU device");
}

export function clonePin<T extends Plain>(data: Pin<T>): Pin<T> {
    throw new Error("There is no GPU device");
}

export function pinnedLoad<T extends Plain>(data: Pin<T>, index: uint32): T {
    throw new Error("There is no GPU device");
}

export function pinnedStore<T extends Plain>(data: mut<Pin<T>>, index: uint32, value: T): void {
    throw new Error("There is no GPU device");
}

export function materialize<T extends Plain>(data: Pin<T>): T[] {
    throw new Error("There is no GPU device");
}

export function materializeInto<T extends Plain>(data: Pin<T>, values: owned<T[]>): T[] {
    throw new Error("There is no GPU device");
}

export function enablePeer(target: NativeQueue, source: NativeQueue): void {
    throw new Error("There is no GPU device");
}

export function order(target: NativeQueue, source: NativeQueue): void {
    throw new Error("There is no GPU device");
}

export function blit<T extends Plain>(target: NativeBuffer<T>, source: NativeBuffer<T>): void {
    throw new Error("There is no GPU device");
}

export function repeat<T extends Plain>(buffer: NativeBuffer<T>, value: T): void {
    throw new Error("There is no GPU device");
}

export function checkpoint(queue: NativeQueue, timed: boolean): Point {
    throw new Error("There is no GPU device");
}

export function claim(point: Point): Claim {
    throw new Error("There is no GPU device");
}

export function synchronize(work: owned<Pending>): Completion {
    throw new Error("There is no GPU device");
}

export function inspect(entries: owned<Entries>, completed: owned<Completion>): Observation {
    throw new Error("There is no GPU device");
}

export function recording(queue: NativeQueue): boolean {
    throw new Error("There is no GPU device");
}

export function depend(queue: NativeQueue, point: Point): void {
    throw new Error("There is no GPU device");
}

export function capture(queue: NativeQueue, commands: () => void): Graph {
    throw new Error("There is no GPU device");
}

export function replayGraph(graph: Graph): void {
    throw new Error("There is no GPU device");
}

export function transferFaults(target: NativeQueue, source: NativeQueue): void {
    throw new Error("There is no GPU device");
}

export function clearFaults(queue: NativeQueue): void {
    throw new Error("There is no GPU device");
}

export function viewRange<T extends Plain>(buffer: NativeBuffer<T>): ViewRange {
    throw new Error("There is no GPU device");
}

export function pointInfo(point: Point): PointInfo {
    throw new Error("There is no GPU device");
}

export function graphHome(graph: Graph): NativeQueue {
    throw new Error("There is no GPU device");
}
