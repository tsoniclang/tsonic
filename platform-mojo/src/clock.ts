import { monotonic } from "std.time";

export function now(): uint64 {
    return uint64(monotonic());
}
