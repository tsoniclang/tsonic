import { attr, native } from "lang:attributes";
import { Copy, Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { type Pointer } from "./pointers";
import { PointerWords } from "./native/Pointers.cs";

import { WordAccess } from "./native/WordAccess.cs";

attr(
    native({
        binds: WordAccess.ByteSize,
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
        binds: WordAccess.ByteAlignment,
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
        binds: PointerWords.FromAddress,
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

attr(native({ binds: PointerWords, category: "handle", identity: true }), {
    ReadInt8: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }) },
    ],
    WriteInt8: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
    ],
    ReadUInt8: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }) },
    ],
    WriteUInt8: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
    ],
    ReadInt16: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }) },
    ],
    WriteInt16: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
    ],
    ReadUInt16: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }) },
    ],
    WriteUInt16: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
    ],
    ReadInt32: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }) },
    ],
    WriteInt32: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
    ],
    ReadUInt32: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }) },
    ],
    WriteUInt32: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
    ],
    ReadInt64: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }) },
    ],
    WriteInt64: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
    ],
    ReadUInt64: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }) },
    ],
    WriteUInt64: [
        native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: {
                text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
            },
        }),
        { p: native({ escapes: "no" }), value: native({ escapes: "no" }) },
    ],
});
declare class Machine implements Copy {
    static ReadInt8(p: Pointer<int8>): int8;
    static WriteInt8(p: Pointer<int8>, value: int8): void;
    static ReadUInt8(p: Pointer<uint8>): uint8;
    static WriteUInt8(p: Pointer<uint8>, value: uint8): void;
    static ReadInt16(p: Pointer<int16>): int16;
    static WriteInt16(p: Pointer<int16>, value: int16): void;
    static ReadUInt16(p: Pointer<uint16>): uint16;
    static WriteUInt16(p: Pointer<uint16>, value: uint16): void;
    static ReadInt32(p: Pointer<int32>): int32;
    static WriteInt32(p: Pointer<int32>, value: int32): void;
    static ReadUInt32(p: Pointer<uint32>): uint32;
    static WriteUInt32(p: Pointer<uint32>, value: uint32): void;
    static ReadInt64(p: Pointer<int64>): int64;
    static WriteInt64(p: Pointer<int64>, value: int64): void;
    static ReadUInt64(p: Pointer<uint64>): uint64;
    static WriteUInt64(p: Pointer<uint64>, value: uint64): void;
}

attr(
    native({
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function readVolatile(p: Pointer<int8>): int8 {
    return unsafe(() => Machine.ReadInt8(p));
}
attr(
    native({
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function readVolatile(p: Pointer<uint8>): uint8 {
    return unsafe(() => Machine.ReadUInt8(p));
}
attr(
    native({
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function readVolatile(p: Pointer<int16>): int16 {
    return unsafe(() => Machine.ReadInt16(p));
}
attr(
    native({
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function readVolatile(p: Pointer<uint16>): uint16 {
    return unsafe(() => Machine.ReadUInt16(p));
}
attr(
    native({
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function readVolatile(p: Pointer<int32>): int32 {
    return unsafe(() => Machine.ReadInt32(p));
}
attr(
    native({
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function readVolatile(p: Pointer<uint32>): uint32 {
    return unsafe(() => Machine.ReadUInt32(p));
}
attr(
    native({
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function readVolatile(p: Pointer<int64>): int64 {
    return unsafe(() => Machine.ReadInt64(p));
}
attr(
    native({
        requires: {
            text: "Read one initialized, readable naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function readVolatile(p: Pointer<uint64>): uint64 {
    return unsafe(() => Machine.ReadUInt64(p));
}

attr(
    native({
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function writeVolatile(p: Pointer<int8>, value: int8): void {
    unsafe(() => Machine.WriteInt8(p, value));
}
attr(
    native({
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function writeVolatile(p: Pointer<uint8>, value: uint8): void {
    unsafe(() => Machine.WriteUInt8(p, value));
}
attr(
    native({
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function writeVolatile(p: Pointer<int16>, value: int16): void {
    unsafe(() => Machine.WriteInt16(p, value));
}
attr(
    native({
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function writeVolatile(p: Pointer<uint16>, value: uint16): void {
    unsafe(() => Machine.WriteUInt16(p, value));
}
attr(
    native({
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function writeVolatile(p: Pointer<int32>, value: int32): void {
    unsafe(() => Machine.WriteInt32(p, value));
}
attr(
    native({
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function writeVolatile(p: Pointer<uint32>, value: uint32): void {
    unsafe(() => Machine.WriteUInt32(p, value));
}
attr(
    native({
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function writeVolatile(p: Pointer<int64>, value: int64): void {
    unsafe(() => Machine.WriteInt64(p, value));
}
attr(
    native({
        requires: {
            text: "Hold exclusive permission to write one naturally aligned word of exactly this width at a live stationary address. Respect the device protocol and prevent conflicting access.",
        },
    }),
);
export function writeVolatile(p: Pointer<uint64>, value: uint64): void {
    unsafe(() => Machine.WriteUInt64(p, value));
}
