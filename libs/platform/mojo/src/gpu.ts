// Mojo platform LLD 13. Assemble public records from device observations.
import { attr, native } from "lang:attributes";
import { Copy, Plain, Send, ThreadBound } from "lang:capabilities";
import { Unsafe } from "lang:unsafe";
import {
    NativeQueue as nativeQueue,
    Allocation as nativeAllocation,
    NativeBuffer as nativeBuffer,
    NativeRoom as nativeRoomType,
    deviceCount as nativeDeviceCount,
    openQueue as nativeOpenQueue,
    canReach as nativeCanReach,
    capacity as nativeCapacity,
    room as nativeRoom,
    subview as nativeSubview,
    allocate as nativeAllocate,
    zero as nativeZero,
    limitDevice as nativeLimitDevice,
    limitApi as nativeLimitApi,
    limitArchitecture as nativeLimitArchitecture,
    limitMajor as nativeLimitMajor,
    limitGroupsX as nativeLimitGroupsX,
    limitGroupsY as nativeLimitGroupsY,
    limitGroupsZ as nativeLimitGroupsZ,
    limitThreadsX as nativeLimitThreadsX,
    limitThreadsY as nativeLimitThreadsY,
    limitThreadsZ as nativeLimitThreadsZ,
    limitThreadsPerGroup as nativeLimitThreadsPerGroup,
    limitSharedBytes as nativeLimitSharedBytes,
    limitMemoryBytes as nativeLimitMemoryBytes,
    viewHome as nativeViewHome,
    viewAllocation as nativeViewAllocation,
    viewCount as nativeViewCount,
    viewStart as nativeViewStart,
} from "./native/gpu_memory.mojo";
import {
    Pin as nativePinType,
    snapshot as nativeSnapshot,
    sendPin as nativeSendPin,
    readPin as nativeReadPin,
    pin as nativePin,
    clonePin as nativeClonePin,
    pinnedLoad as nativePinnedLoad,
    pinnedStore as nativePinnedStore,
    materialize as nativeMaterialize,
    materializeInto as nativeMaterializeInto,
    enablePeer as nativeEnablePeer,
    order as nativeOrder,
    blit as nativeBlit,
    repeat as nativeRepeat,
} from "./native/gpu_transfer.mojo";
import {
    Point as nativePoint,
    Graph as nativeGraph,
    Entries as nativeEntries,
    Completion as nativeCompletion,
    Pending as nativePending,
    Observation as nativeObservation,
    checkpoint as nativeCheckpoint,
    claim as nativeClaim,
    waitOf as nativeWaitOf,
    inspect as nativeInspect,
    synchronize as nativeSynchronize,
    recording as nativeRecording,
    depend as nativeDepend,
    capture as nativeCapture,
    replayGraph as nativeReplayGraph,
    transferFaults as nativeTransferFaults,
    clearFaults as nativeClearFaults,
    graphHome as nativeGraphHome,
    pointDevice as nativePointDevice,
    pointTimed as nativePointTimed,
    faultCode as nativeFaultCode,
    faultPlace as nativeFaultPlace,
    observedTime as nativeObservedTime,
} from "./native/gpu_schedule.mojo";

attr(native({ binds: nativeQueue, category: "handle", identity: true }));
export declare class NativeQueue implements Copy, ThreadBound {}

attr(native({ binds: nativeAllocation, category: "handle", identity: true }));
export declare class Allocation implements Copy, ThreadBound {}

attr(
    native({
        binds: nativeBuffer,
        category: "handle",
        device: true,
        encoded: true,
        types: [{ takes: "any", storage: "stored" }],
    }),
);
export declare class NativeBuffer<T extends Plain> implements Copy, ThreadBound {}

attr(
    native({
        binds: nativeRoomType,
        category: "handle",
        device: true,
        encoded: true,
        types: [{ takes: "any", storage: "stored" }],
    }),
);
export declare class NativeRoom<T extends Plain> implements Copy, ThreadBound {}

attr(native({ binds: nativePoint, category: "handle" }));
export declare class Point implements Copy, ThreadBound {}

attr(native({ binds: nativeGraph, category: "handle" }));
export declare class Graph implements Copy, ThreadBound {}

attr(
    native({
        binds: nativePinType,
        category: "owner",
        release: "platform",
        types: [{ takes: "any", storage: "stored" }],
    }),
);
export declare class Pin<T extends Plain> implements ThreadBound {}

attr(native({ binds: nativeEntries, category: "owner", release: "platform" }));
export declare class Entries implements ThreadBound {}

attr(native({ binds: nativeCompletion, category: "owner", release: "platform" }));
export declare class Completion implements Unsafe<Send> {}

export type Claim = { entries: Entries; wait: Pending };

attr(native({ binds: nativePending, category: "owner", release: "platform" }));
export declare class Pending implements Unsafe<Send> {}

attr(native({ binds: nativeObservation, category: "owner", release: "platform" }));
declare class Reading implements ThreadBound {}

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

attr(native({ binds: nativeDeviceCount, thread: "program", requires: "nothing", fails: true, reenters: false }));
export declare function deviceCount(): uint32;

attr(
    native({
        binds: nativeOpenQueue,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        callsThroughResult: "none",
    }),
    { index: native({ escapes: "no" }) },
);
export declare function openQueue(index: uint32): origins<NativeQueue, never>;

attr(native({ binds: nativeCanReach, thread: "program", requires: "nothing", fails: true, reenters: false }), {
    queue: native({ escapes: "no" }),
    peer: native({ escapes: "no" }),
});
export declare function canReach(queue: NativeQueue, peer: uint32): boolean;

attr(
    native({
        binds: nativeCapacity,
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
        types: [{ takes: "any" }],
    }),
    { buffer: native({ escapes: "no" }), bytes: native({ escapes: "no" }) },
);
export declare function capacity<T extends Plain>(buffer: NativeBuffer<T>, bytes: uint32): uint32;

attr(
    native({
        binds: nativeRoom,
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { count: native({ escapes: "no" }) },
);
export declare function room<T extends Plain>(count: uint32): origins<NativeRoom<T>, never>;

attr(
    native({
        binds: nativeSubview,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { buffer: native({ escapes: "no" }), start: native({ escapes: "no" }), count: native({ escapes: "no" }) },
);
export declare function subview<T extends Plain>(
    buffer: NativeBuffer<T>,
    start: uint32,
    count: uint32,
): origins<NativeBuffer<T>, never>;

attr(
    native({
        binds: nativeAllocate,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { queue: native({ escapes: "no" }), count: native({ escapes: "no" }) },
);
export declare function allocate<T extends Plain>(queue: NativeQueue, count: uint32): origins<NativeBuffer<T>, never>;

attr(
    native({
        binds: nativeZero,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
    }),
    { buffer: native({ escapes: "no" }) },
);
export declare function zero<T extends Plain>(buffer: NativeBuffer<T>): void;

attr(
    native({
        binds: nativeSnapshot,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { queue: native({ escapes: "no" }), values: native({ escapes: "no" }) },
);
export declare function snapshot<T extends Plain>(queue: NativeQueue, values: Slice<T>): origins<Pin<T>, never>;

attr(
    native({
        binds: nativeSendPin,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
    }),
    { queue: native({ escapes: "no" }), buffer: native({ escapes: "no" }), data: native({ escapes: "no" }) },
);
export declare function sendPin<T extends Plain>(queue: NativeQueue, buffer: NativeBuffer<T>, data: Pin<T>): void;

attr(
    native({
        binds: nativeReadPin,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
    }),
    { buffer: native({ escapes: "no" }), data: native({ escapes: "no" }) },
);
export declare function readPin<T extends Plain>(buffer: NativeBuffer<T>, data: Pin<T>): void;

attr(
    native({
        binds: nativePin,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { queue: native({ escapes: "no" }), count: native({ escapes: "no" }), clear: native({ escapes: "no" }) },
);
export declare function pin<T extends Plain>(queue: NativeQueue, count: uint32, clear: boolean): origins<Pin<T>, never>;

attr(
    native({
        binds: nativeClonePin,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { data: native({ escapes: "no" }) },
);
export declare function clonePin<T extends Plain>(data: Pin<T>): origins<Pin<T>, never>;

attr(
    native({
        binds: nativePinnedLoad,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { data: native({ escapes: "no" }), index: native({ escapes: "no" }) },
);
export declare function pinnedLoad<T extends Plain>(data: Pin<T>, index: uint32): origins<T, never>;

attr(
    native({
        binds: nativePinnedStore,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
    }),
    { data: native({ escapes: "no" }), index: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function pinnedStore<T extends Plain>(data: mut<Pin<T>>, index: uint32, value: T): void;

attr(
    native({
        binds: nativeMaterialize,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { data: native({ escapes: "no" }) },
);
export declare function materialize<T extends Plain>(data: Pin<T>): origins<T[], never>;

attr(
    native({
        binds: nativeMaterializeInto,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { data: native({ escapes: "no" }), values: native({ escapes: "no", keeps: false }) },
);
export declare function materializeInto<T extends Plain>(data: Pin<T>, values: owned<T[]>): origins<T[], never>;

attr(native({ binds: nativeEnablePeer, thread: "program", requires: "nothing", fails: true, reenters: false }), {
    target: native({ escapes: "no" }),
    source: native({ escapes: "no" }),
});
export declare function enablePeer(target: NativeQueue, source: NativeQueue): void;

attr(native({ binds: nativeOrder, thread: "program", requires: "nothing", fails: true, reenters: false }), {
    target: native({ escapes: "no" }),
    source: native({ escapes: "no" }),
});
export declare function order(target: NativeQueue, source: NativeQueue): void;

attr(
    native({
        binds: nativeBlit,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
    }),
    { target: native({ escapes: "no" }), source: native({ escapes: "no" }) },
);
export declare function blit<T extends Plain>(target: NativeBuffer<T>, source: NativeBuffer<T>): void;

attr(
    native({
        binds: nativeRepeat,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }],
    }),
    { buffer: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function repeat<T extends Plain>(buffer: NativeBuffer<T>, value: T): void;

attr(
    native({
        binds: nativeCheckpoint,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        callsThroughResult: "none",
    }),
    { queue: native({ escapes: "no" }), timed: native({ escapes: "no" }) },
);
export declare function checkpoint(queue: NativeQueue, timed: boolean): origins<Point, never>;

attr(
    native({
        binds: nativeClaim,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        callsThroughResult: "none",
    }),
    { point: native({ escapes: "no" }) },
);
declare function claimEntries(point: Point): origins<Entries, never>;

attr(
    native({
        binds: nativeWaitOf,
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
        callsThroughResult: "none",
    }),
    { entries: native({ escapes: "no" }) },
);
declare function waitOf(entries: Entries): origins<Pending, never>;

attr(
    native({
        binds: nativeSynchronize,
        thread: "any",
        requires: "nothing",
        fails: true,
        reenters: false,
        callsThroughResult: "none",
    }),
    { work: native({ escapes: "no", keeps: false }) },
);
export declare function synchronize(work: owned<Pending>): origins<Completion, never>;

attr(
    native({
        binds: nativeInspect,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: false,
        callsThroughResult: "none",
    }),
    { entries: native({ escapes: "no", keeps: false }), completed: native({ escapes: "no", keeps: false }) },
);
declare function inspectEntries(entries: owned<Entries>, completed: owned<Completion>): origins<Reading, never>;

attr(native({ binds: nativeRecording, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
export declare function recording(queue: NativeQueue): boolean;

attr(native({ binds: nativeDepend, thread: "program", requires: "nothing", fails: true, reenters: false }), {
    queue: native({ escapes: "no" }),
    point: native({ escapes: "no" }),
});
export declare function depend(queue: NativeQueue, point: Point): void;

attr(
    native({
        binds: nativeCapture,
        thread: "program",
        requires: "nothing",
        fails: true,
        reenters: true,
        callsThroughResult: "none",
    }),
    {
        queue: native({ escapes: "no" }),
        commands: native({ escapes: "no", keeps: false, calls: ["during"], accepts: "native" }),
    },
);
export declare function capture(queue: NativeQueue, commands: () => void): origins<Graph, never>;

attr(native({ binds: nativeReplayGraph, thread: "program", requires: "nothing", fails: true, reenters: false }), {
    graph: native({ escapes: "no" }),
});
export declare function replayGraph(graph: Graph): void;

attr(native({ binds: nativeTransferFaults, thread: "program", requires: "nothing", fails: true, reenters: false }), {
    target: native({ escapes: "no" }),
    source: native({ escapes: "no" }),
});
export declare function transferFaults(target: NativeQueue, source: NativeQueue): void;

attr(native({ binds: nativeClearFaults, thread: "program", requires: "nothing", fails: true, reenters: false }), {
    queue: native({ escapes: "no" }),
});
export declare function clearFaults(queue: NativeQueue): void;

attr(
    native({
        binds: nativeGraphHome,
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
        callsThroughResult: "none",
    }),
    { graph: native({ escapes: "no" }) },
);
export declare function graphHome(graph: Graph): origins<NativeQueue, never>;

attr(native({ binds: nativeLimitDevice, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitDevice(queue: NativeQueue): uint32;

attr(native({ binds: nativeLimitApi, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitApi(queue: NativeQueue): string;

attr(
    native({ binds: nativeLimitArchitecture, thread: "program", requires: "nothing", fails: false, reenters: false }),
    { queue: native({ escapes: "no" }) },
);
declare function limitArchitecture(queue: NativeQueue): string;

attr(native({ binds: nativeLimitMajor, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitMajor(queue: NativeQueue): uint32;

attr(native({ binds: nativeLimitGroupsX, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitGroupsX(queue: NativeQueue): uint32;

attr(native({ binds: nativeLimitGroupsY, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitGroupsY(queue: NativeQueue): uint32;

attr(native({ binds: nativeLimitGroupsZ, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitGroupsZ(queue: NativeQueue): uint32;

attr(native({ binds: nativeLimitThreadsX, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitThreadsX(queue: NativeQueue): uint32;

attr(native({ binds: nativeLimitThreadsY, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitThreadsY(queue: NativeQueue): uint32;

attr(native({ binds: nativeLimitThreadsZ, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitThreadsZ(queue: NativeQueue): uint32;

attr(
    native({
        binds: nativeLimitThreadsPerGroup,
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    { queue: native({ escapes: "no" }) },
);
declare function limitThreadsPerGroup(queue: NativeQueue): uint32;

attr(native({ binds: nativeLimitSharedBytes, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitSharedBytes(queue: NativeQueue): uint32;

attr(native({ binds: nativeLimitMemoryBytes, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    queue: native({ escapes: "no" }),
});
declare function limitMemoryBytes(queue: NativeQueue): uint64;

attr(
    native({
        binds: nativeViewHome,
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { buffer: native({ escapes: "no" }) },
);
declare function viewHome<T extends Plain>(buffer: NativeBuffer<T>): origins<NativeQueue, never>;

attr(
    native({
        binds: nativeViewAllocation,
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
    }),
    { buffer: native({ escapes: "no" }) },
);
declare function viewAllocation<T extends Plain>(buffer: NativeBuffer<T>): origins<Allocation, never>;

attr(
    native({
        binds: nativeViewCount,
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
        types: [{ takes: "any" }],
    }),
    { buffer: native({ escapes: "no" }) },
);
declare function viewCount<T extends Plain>(buffer: NativeBuffer<T>): uint32;

attr(
    native({
        binds: nativeViewStart,
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
        types: [{ takes: "any" }],
    }),
    { buffer: native({ escapes: "no" }) },
);
declare function viewStart<T extends Plain>(buffer: NativeBuffer<T>): uint32;

attr(native({ binds: nativePointDevice, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    point: native({ escapes: "no" }),
});
declare function pointDevice(point: Point): uint32;

attr(native({ binds: nativePointTimed, thread: "program", requires: "nothing", fails: false, reenters: false }), {
    point: native({ escapes: "no" }),
});
declare function pointTimed(point: Point): boolean;

attr(native({ binds: nativeFaultCode, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    result: native({ escapes: "no" }),
});
declare function faultCode(result: Reading): uint32;

attr(native({ binds: nativeFaultPlace, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    result: native({ escapes: "no" }),
});
declare function faultPlace(result: Reading): string;

attr(native({ binds: nativeObservedTime, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    result: native({ escapes: "no" }),
});
declare function observedTime(result: Reading): uint64 | null;

export function properties(queue: NativeQueue): Properties {
    return {
        device: limitDevice(queue),
        api: limitApi(queue),
        architecture: limitArchitecture(queue),
        major: limitMajor(queue),
        groupsX: limitGroupsX(queue),
        groupsY: limitGroupsY(queue),
        groupsZ: limitGroupsZ(queue),
        threadsX: limitThreadsX(queue),
        threadsY: limitThreadsY(queue),
        threadsZ: limitThreadsZ(queue),
        threadsPerGroup: limitThreadsPerGroup(queue),
        sharedBytes: limitSharedBytes(queue),
        memoryBytes: limitMemoryBytes(queue),
    };
}

export function viewRange<T extends Plain>(buffer: NativeBuffer<T>): ViewRange {
    return {
        home: viewHome<T>(buffer),
        allocation: viewAllocation<T>(buffer),
        start: viewStart<T>(buffer),
        count: viewCount<T>(buffer),
    };
}

export function pointInfo(point: Point): PointInfo {
    return { device: pointDevice(point), timed: pointTimed(point) };
}

export function claim(point: Point): Claim {
    const entries = claimEntries(point);
    const wait = waitOf(entries);
    return { entries: move(entries), wait: move(wait) };
}

export function inspect(entries: owned<Entries>, completed: owned<Completion>): Observation {
    const result = inspectEntries(move(entries), move(completed));
    return { code: faultCode(result), place: faultPlace(result), stamp: observedTime(result) };
}
