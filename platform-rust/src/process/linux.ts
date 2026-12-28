import type { rlimit } from "libc";

export declare function getrlimit(resource: uint32, rlim: mut<rlimit>): int32;
