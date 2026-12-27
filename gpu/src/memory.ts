import type { Triple } from "./shape";

export declare class NativeQueue implements ImplicitlyCopyable {}
export declare class NativeBuffer<T extends Plain> implements ImplicitlyCopyable {}
export declare class NativeRoom<T extends Plain> implements ImplicitlyCopyable {}

export declare function countOf<T extends Plain>(buffer: NativeBuffer<T>): uint32;
export declare function capacity<T extends Plain>(buffer: NativeBuffer<T>, bytes: uint32): uint32;
export declare function firstQueue(): NativeQueue | null;
export declare function upload<T extends Plain>(queue: NativeQueue, values: Slice<T>): NativeBuffer<T>;
export declare function download<T extends Plain>(buffer: NativeBuffer<T>): Task<T[]>;

export declare class Limits implements ImplicitlyCopyable {
    readonly groups: Triple;
    readonly threads: Triple;
    readonly threadsPerGroup: uint32;
    readonly sharedBytes: uint32;
    readonly memoryBytes: uint64;
}

export declare function allQueues(): NativeQueue[];
export declare function newQueue(queue: NativeQueue): NativeQueue;
export declare function deviceLimits(queue: NativeQueue): Limits;
export declare function supports(queue: NativeQueue, feature: string): boolean;
export declare function done(queue: NativeQueue): Task<void>;
export declare function empty<T extends Plain>(queue: NativeQueue, count: uint32): NativeBuffer<T>;
export declare function part<T extends Plain>(buffer: NativeBuffer<T>, start: uint32, count: uint32): NativeBuffer<T>;
export declare function room<T extends Plain>(count: uint32): NativeRoom<T>;
export declare function writeTo<T extends Plain>(queue: NativeQueue, buffer: NativeBuffer<T>, values: Slice<T>): void;
export declare function write<T extends Plain>(buffer: NativeBuffer<T>, values: Slice<T>): void;
export declare function downloadInto<T extends Plain>(buffer: NativeBuffer<T>, values: owned<T[]>): Task<T[]>;
