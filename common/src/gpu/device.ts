import { bfloat16 } from "lang:numbers";
import { ImplicitlyCopyable, Plain } from "lang:capabilities";
import { comptime } from "lang:comptime";
import type { Grid, Triple } from "./shape";
import type { Buffer, Room } from "./buffer";

type Whole = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64;
type Numeric = Whole | float16 | bfloat16 | float32 | float64;

export declare class Wave implements ImplicitlyCopyable {
    readonly lane: uint32;
    readonly size: uint32;
    readonly index: uint32;

    sum<T extends Numeric>(value: T): T;
    min<T extends Numeric>(value: T): T;
    max<T extends Numeric>(value: T): T;
    scan<T extends Numeric>(value: T): T;
    and<T extends Whole>(value: T): T;
    or<T extends Whole>(value: T): T;
    any(test: boolean): boolean;
    all(test: boolean): boolean;
    votes(test: boolean): uint64;
    from<T extends Numeric>(value: T, lane: uint32): T;
    up<T extends Numeric>(value: T, n: uint32): T;
    down<T extends Numeric>(value: T, n: uint32): T;
    swap<T extends Numeric>(value: T, mask: uint32): T;
    first<T extends Numeric>(value: T): T;
    join<T extends Numeric>(value: T, combine: (left: T, right: T) => T): T;
}

export declare class At implements ImplicitlyCopyable {
    readonly index: uint32;
    readonly global: Triple;
    readonly group: Triple;
    readonly thread: Triple;
    readonly grid: Grid;
    readonly wave: Wave;

    read<T extends Plain>(buffer: Buffer<T>): borrow<Slice<T>, buffer>;
    set<T extends Plain>(buffer: Buffer<T>, value: T): void;
    cells<T extends Plain>(buffer: Buffer<T>): Cells<T>;
    shared<T extends Plain, N extends comptime<uint32>>(): Cells<T>;
    shared<T extends Plain>(room: Room<T>): Cells<T>;
    sum<T extends Numeric>(value: T): T;
    min<T extends Numeric>(value: T): T;
    max<T extends Numeric>(value: T): T;
    scan<T extends Numeric>(value: T): T;
    from<T extends Numeric>(value: T, thread: uint32): T;
    barrier(): void;
    fence(): void;
    fail(message: string): void;
    has(feature: string): boolean;
}

export declare class Cells<T extends Plain> implements ImplicitlyCopyable {
    load(index: uint32): T;
    loadAt(index: uint32): T;
    store(index: uint32, value: T): void;
    storeAt(index: uint32, value: T): void;
    add(index: uint32, value: T): T;
    subtract(index: uint32, value: T): T;
    min(index: uint32, value: T): T;
    max(index: uint32, value: T): T;
    and(index: uint32, value: T): T;
    or(index: uint32, value: T): T;
    xor(index: uint32, value: T): T;
    exchange(index: uint32, value: T): T;
    compareExchange(index: uint32, expected: T, desired: T): T;
}
