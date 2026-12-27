import type { NativeBuffer, NativeQueue } from "./memory";

export declare class Staging<T extends Plain> {
    private values: T[];
    count(): uint32;
    load(index: uint32): T;
    store(this: mut<Staging<T>>, index: uint32, value: T): void;
}

export declare function staging<T extends Plain>(queue: NativeQueue, count: uint32): Staging<T>;
export declare function fill<T extends Plain>(buffer: NativeBuffer<T>, value: T): void;
export declare function copyTo<T extends Plain>(source: NativeBuffer<T>, destination: NativeBuffer<T>): void;
export declare function stageWrite<T extends Plain>(buffer: NativeBuffer<T>, values: Staging<T>): void;
export declare function stageRead<T extends Plain>(buffer: NativeBuffer<T>, values: owned<Staging<T>>): Task<Staging<T>>;
