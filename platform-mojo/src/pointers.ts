import { ImplicitlyCopyable, Plain } from "lang:capabilities";

export declare class Pointer<T extends Plain> implements ImplicitlyCopyable {
    offset(delta: int64): Pointer<T>;
    cast<U extends Plain>(): Pointer<U>;
    read(): T;
    write(value: T): void;
}

export declare function readAddress<T extends Plain>(source: Slice<T>): Pointer<T>;
export declare function address<T extends Plain>(source: mut<Slice<T>>): Pointer<T>;
export declare function heapAllocate<T extends Plain>(count: uint32): Pointer<T>;
export declare function freeBlock<T extends Plain>(first: Pointer<T>, count: uint32): void;
export declare function copyPrefix<T extends Plain>(target: Pointer<T>, source: Pointer<T>, count: uint32): void;
