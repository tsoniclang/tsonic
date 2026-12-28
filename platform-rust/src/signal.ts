import type { sigaction } from "libc";

export declare function install(n: int32, fd: int32): sigaction;
export declare function restore(n: int32, old: sigaction): void;
