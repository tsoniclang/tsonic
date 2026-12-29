import {
    read_address as nativeReadAddress,
    address as nativeAddress,
    heap_allocate as nativeHeapAllocate,
    free_block as nativeFreeBlock,
    copy_prefix as nativeCopyPrefix,
    view as nativeView,
    edit as nativeEdit,
} from "./native/pointers.rs";
import { attr, native } from "lang:attributes";
import { ThreadBound } from "lang:capabilities";
import { Copy, Plain } from "lang:capabilities";

attr(
    native({
        runtime: "pointer.Pointer",
        category: "handle",
        identity: true,
        types: [{ takes: "any", storage: "absent" }],
    }),
    {
        cast: native({
            runtime: "pointer.cast",
            types: [{ takes: "any" }],
            fails: false,
            reenters: false,
            thread: "any",
            requires: "nothing",
        }),
        offset: native({
            runtime: "pointer.offset",
            fails: false,
            reenters: false,
            thread: "any",
            requires: {
                text: "Use a representable element displacement within one live allocation or one element past its end.",
            },
        }),
        read: native({
            runtime: "pointer.read",
            fails: false,
            reenters: false,
            thread: "any",
            requires: { text: "Read one aligned, live, initialized element without conflicting access." },
        }),
        write: [
            native({
                runtime: "pointer.write",
                fails: false,
                reenters: false,
                thread: "any",
                requires: { text: "Hold exclusive access to one aligned, live element and supply its complete value." },
            }),
            { value: native({ escapes: "no" }) },
        ],
    },
);
export declare class Pointer<T extends Plain> implements Copy, ThreadBound {
    cast<U extends Plain>(): Pointer<U>;
    offset(delta: int64): Pointer<T>;
    read(): T;
    write(value: T): void;
}

attr(
    native({
        binds: nativeReadAddress,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: {
            text: "Keep the view live and stationary, read only within it and allow no write or retention through this pointer or any derived address.",
        },
    }),
    { source: native({ escapes: "no" }) },
);
export declare function readAddress<T extends Plain>(source: Slice<T>): Pointer<T>;
attr(
    native({
        binds: nativeAddress,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: {
            text: "Keep the source live and stationary through the last raw access and respect the bounds and access rights of the slice.",
        },
    }),
    { source: native({ escapes: "no", writes: ["none", "none"] }) },
);
export declare function address<T extends Plain>(source: mut<Slice<T>>): Pointer<T>;
attr(
    native({
        binds: nativeHeapAllocate,
        types: [{ takes: "any" }],
        fails: true,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
);
export declare function heapAllocate<T extends Plain>(count: uint32): Pointer<T>;
attr(
    native({
        binds: nativeFreeBlock,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: { text: "Return the original heap allocation once with its exact count and no future access." },
    }),
);
export declare function freeBlock<T extends Plain>(first: Pointer<T>, count: uint32): void;
attr(
    native({
        binds: nativeCopyPrefix,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: {
            text: "The disjoint blocks fit the count. Read initialized elements and hold exclusive write access to the destination.",
        },
    }),
);
export declare function copyPrefix<T extends Plain>(target: Pointer<T>, source: Pointer<T>, count: uint32): void;

attr(
    native({
        binds: nativeView,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: {
            text: "Keep the initialized native allocation live and unchanged for the loan. Never project a managed interior address.",
        },
    }),
    { first: native({ escapes: "result" }) },
);
export declare function view<T extends Plain>(first: Pointer<T>, count: uint32): borrow<Slice<T>, first>;
attr(
    native({
        binds: nativeEdit,
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: {
            text: "Hold a live exclusive native range throughout the loan. Never project a managed interior address.",
        },
    }),
    { first: native({ escapes: "result", writes: ["none", "none"] }) },
);
export declare function edit<T extends Plain>(first: mut<Pointer<T>>, count: uint32): mut<Slice<T>, first>;
