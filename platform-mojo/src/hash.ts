import { keep as observe } from "std.benchmark.compiler";

// LLD §10. The reference stays inside the pinned scalar call.
export function keep(value: uint32): uint32 {
    observe(value);
    return value;
}
