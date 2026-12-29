import { attr, native } from "lang:attributes";
import { Plain } from "lang:capabilities";
import { comptime } from "lang:comptime";

// The selected writer owns the list representation and the closed fixed extent.
attr(
    native({
        runtime: "memory.list",
        types: [{ takes: "any" }],
        fails: true,
        reenters: false,
        thread: "any",
        requires: { text: "Write all elements before reading, copying, exposing or relocating the list." },
    }),
);
export declare function listMemory<T extends Plain>(count: uint32): T[];
attr(
    native({
        runtime: "memory.array",
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: { text: "Write all elements before reading, copying or exposing the array." },
    }),
);
export declare function arrayMemory<T extends Plain, N extends comptime<uint32>>(): T[N];
