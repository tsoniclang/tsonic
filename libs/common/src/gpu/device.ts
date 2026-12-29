import { attr, native } from "lang:attributes";
import { bfloat16 } from "lang:numbers";
import { Copy, Plain } from "lang:capabilities";
import { comptime } from "lang:comptime";
import type { Grid, Triple } from "./shape";
import type { Buffer, Room } from "./buffer";

type Whole = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64;
type Numeric = Whole | float16 | bfloat16 | float32 | float64;

attr(native({ category: "value", device: true, deviceFeature: "waves" }), {
    size: native({ deviceRole: "uniform" }),
    sum: native({
        device: true,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    min: native({
        device: true,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    max: native({
        device: true,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    scan: native({
        device: true,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    and: native({
        device: true,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    or: native({
        device: true,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    any: native({ device: true, fails: false, reenters: false, thread: "any", requires: "nothing" }),
    all: native({ device: true, fails: false, reenters: false, thread: "any", requires: "nothing" }),
    votes: native({ device: true, fails: false, reenters: false, thread: "any", requires: "nothing" }),
    from: native({
        device: true,
        types: [{ takes: "any" }],
        devicePlace: true,
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    up: native({
        device: true,
        types: [{ takes: "any" }],
        devicePlace: true,
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    down: native({
        device: true,
        types: [{ takes: "any" }],
        devicePlace: true,
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    swap: native({
        device: true,
        types: [{ takes: "any" }],
        devicePlace: true,
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    first: native({
        device: true,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    join: [
        native({
            device: true,
            types: [{ takes: "any" }],
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { combine: native({ escapes: "no", calls: ["during", "repeated"], accepts: "native" }) },
    ],
});
export declare class Wave implements Copy {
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

attr(native({ runtime: "gpu.at", category: "value", device: true }), {
    group: native({ deviceRole: "uniform" }),
    grid: native({ deviceRole: "uniform" }),
    read: [
        native({
            device: true,
            deviceRole: "read",
            types: [{ takes: "any" }],
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { buffer: native({ escapes: "result" }) },
    ],
    set: [
        native({
            device: true,
            deviceRole: "write",
            devicePlace: true,
            types: [{ takes: "any" }],
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { value: native({ escapes: "no" }) },
    ],
    cells: native({
        device: true,
        deviceRole: "cells",
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    "shared()": native({
        device: true,
        deviceRole: "shared",
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    "shared(Room<T>)": native({
        device: true,
        deviceRole: "cells",
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    barrier: native({
        device: true,
        deviceRole: "barrier",
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    fence: native({ device: true, fails: false, reenters: false, thread: "any", requires: "nothing" }),
    fail: [
        native({ device: true, deviceRole: "fail", fails: false, reenters: false, thread: "any", requires: "nothing" }),
        { message: native({ escapes: "no" }) },
    ],
    has: [
        native({ device: true, deviceRole: "has", fails: false, reenters: false, thread: "any", requires: "nothing" }),
        { feature: native({ escapes: "no" }) },
    ],
    sum: native({
        device: true,
        types: [{ takes: "any" }],
        deviceRole: "barrier",
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    min: native({
        device: true,
        types: [{ takes: "any" }],
        deviceRole: "barrier",
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    max: native({
        device: true,
        types: [{ takes: "any" }],
        deviceRole: "barrier",
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    scan: native({
        device: true,
        types: [{ takes: "any" }],
        deviceRole: "barrier",
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    from: native({
        device: true,
        types: [{ takes: "any" }],
        deviceRole: "barrier",
        devicePlace: true,
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
});
export declare class At implements Copy {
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

attr(native({ category: "handle", device: true, types: [{ takes: "any", storage: "stored" }] }), {
    load: native({
        device: true,
        devicePlace: true,
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    loadAt: native({
        device: true,
        requires: { text: "The index is less than the cell count." },
        fails: false,
        reenters: false,
        thread: "any",
    }),
    store: [
        native({ device: true, devicePlace: true, fails: false, reenters: false, thread: "any", requires: "nothing" }),
        { value: native({ escapes: "no" }) },
    ],
    storeAt: [
        native({
            device: true,
            requires: { text: "The index is less than the cell count." },
            fails: false,
            reenters: false,
            thread: "any",
        }),
        { value: native({ escapes: "no" }) },
    ],
    add: [
        native({
            device: true,
            devicePlace: true,
            deviceRole: "atomic",
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { value: native({ escapes: "no" }) },
    ],
    subtract: [
        native({
            device: true,
            devicePlace: true,
            deviceRole: "atomic",
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { value: native({ escapes: "no" }) },
    ],
    min: [
        native({
            device: true,
            devicePlace: true,
            deviceRole: "atomic",
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { value: native({ escapes: "no" }) },
    ],
    max: [
        native({
            device: true,
            devicePlace: true,
            deviceRole: "atomic",
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { value: native({ escapes: "no" }) },
    ],
    and: [
        native({
            device: true,
            devicePlace: true,
            deviceRole: "atomicBits",
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { value: native({ escapes: "no" }) },
    ],
    or: [
        native({
            device: true,
            devicePlace: true,
            deviceRole: "atomicBits",
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { value: native({ escapes: "no" }) },
    ],
    xor: [
        native({
            device: true,
            devicePlace: true,
            deviceRole: "atomicBits",
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { value: native({ escapes: "no" }) },
    ],
    exchange: [
        native({
            device: true,
            devicePlace: true,
            deviceRole: "atomic",
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { value: native({ escapes: "no" }) },
    ],
    compareExchange: [
        native({
            device: true,
            devicePlace: true,
            deviceRole: "atomic",
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        { expected: native({ escapes: "no" }), desired: native({ escapes: "no" }) },
    ],
});
export declare class Cells<T extends Plain> implements Copy {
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
