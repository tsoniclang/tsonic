import { attr, native } from "lang:attributes";
import { Plain } from "lang:capabilities";
import { type Pointer } from "./pointers";
import {
    byte_size,
    byte_alignment,
    from_address,
    read_i8,
    write_i8,
    read_u8,
    write_u8,
    read_i16,
    write_i16,
    read_u16,
    write_u16,
    read_i32,
    write_i32,
    read_u32,
    write_u32,
    read_i64,
    write_i64,
    read_u64,
    write_u64,
} from "./native/word_ops.mojo";

attr(
    native({
        binds: byte_size,
        thread: "any",
        fails: false,
        reenters: false,
        requires: "nothing",
        types: [{ takes: "any" }],
    }),
);
export declare function byteSize<T extends Plain>(): uint64;

attr(
    native({
        binds: byte_alignment,
        thread: "any",
        fails: false,
        reenters: false,
        requires: "nothing",
        types: [{ takes: "any" }],
    }),
);
export declare function byteAlignment<T extends Plain>(): uint64;

attr(
    native({
        binds: from_address,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Supply a nonzero mapped address with permission to recover the pointer. Keep its storage live and stationary through every use.",
        },
    }),
    { address: native({ escapes: "no" }) },
);
export declare function mappedAddress(address: uint64): Pointer<uint8>;

attr(
    native({
        binds: read_i8,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function readVolatile(p: Pointer<int8>): int8;
attr(
    native({
        binds: read_u8,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function readVolatile(p: Pointer<uint8>): uint8;
attr(
    native({
        binds: read_i16,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function readVolatile(p: Pointer<int16>): int16;
attr(
    native({
        binds: read_u16,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function readVolatile(p: Pointer<uint16>): uint16;
attr(
    native({
        binds: read_i32,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function readVolatile(p: Pointer<int32>): int32;
attr(
    native({
        binds: read_u32,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function readVolatile(p: Pointer<uint32>): uint32;
attr(
    native({
        binds: read_i64,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function readVolatile(p: Pointer<int64>): int64;
attr(
    native({
        binds: read_u64,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function readVolatile(p: Pointer<uint64>): uint64;

attr(
    native({
        binds: write_i8,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function writeVolatile(p: Pointer<int8>, value: int8): void;
attr(
    native({
        binds: write_u8,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function writeVolatile(p: Pointer<uint8>, value: uint8): void;
attr(
    native({
        binds: write_i16,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function writeVolatile(p: Pointer<int16>, value: int16): void;
attr(
    native({
        binds: write_u16,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function writeVolatile(p: Pointer<uint16>, value: uint16): void;
attr(
    native({
        binds: write_i32,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function writeVolatile(p: Pointer<int32>, value: int32): void;
attr(
    native({
        binds: write_u32,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function writeVolatile(p: Pointer<uint32>, value: uint32): void;
attr(
    native({
        binds: write_i64,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function writeVolatile(p: Pointer<int64>, value: int64): void;
attr(
    native({
        binds: write_u64,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
    { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
);
export declare function writeVolatile(p: Pointer<uint64>, value: uint64): void;
