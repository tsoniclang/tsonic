import type { rlimit } from "libc";
import type { CString } from "std::ffi";

export declare function inotify_init1(flags: int32): int32;
export declare function inotify_add_watch(fd: int32, path: CString, mask: uint32): int32;
export declare function inotify_rm_watch(fd: int32, wd: int32): int32;
export declare function getrlimit(resource: uint32, rlim: mut<rlimit>): int32;
