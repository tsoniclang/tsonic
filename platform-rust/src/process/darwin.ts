import type { rlimit } from "libc";
import type { Pointer } from "../pointers";

export declare function getrlimit(resource: int32, rlim: mut<rlimit>): int32;
export declare function pthread_self(): uint64;
export declare function pthread_mach_thread_np(thread: uint64): uint32;
export declare function thread_info(target_act: uint32, flavor: uint32, thread_info_out: Pointer<int32>, thread_info_outCnt: mut<Slice<uint32>>): int32;
export declare function proc_pidinfo(pid: int32, flavor: int32, arg: uint64, buffer: Pointer<uint8>, buffersize: int32): int32;
