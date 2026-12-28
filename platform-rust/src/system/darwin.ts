import type { kevent, rlimit, timespec } from "libc";
import type { Pointer } from "../pointers";

export declare function kqueue(): int32;
export declare function fcntl(fd: int32, cmd: int32, extra: int32): int32;
export declare function getrlimit(resource: int32, rlim: mut<rlimit>): int32;
export declare function pthread_self(): uint64;
export declare function pthread_mach_thread_np(thread: uint64): uint32;
export declare function thread_info(target_act: uint32, flavor: uint32, thread_info_out: Pointer<int32>, thread_info_outCnt: mut<Slice<uint32>>): int32;
export declare function proc_pidinfo(pid: int32, flavor: int32, arg: uint64, buffer: Pointer<uint8>, buffersize: int32): int32;
export declare function getloadavg(loadavg: mut<Slice<float64>>, nelem: int32): int32;
export declare function mach_host_self(): uint32;
export declare function sysconf(name: int32): int64;
export declare function host_statistics64(host_priv: uint32, flavor: int32, host_info64_out: Pointer<int32>, host_info64_outCnt: mut<Slice<uint32>>): int32;
export declare function kevent_(kq: int32, changelist: Slice<kevent>, nchanges: int32, eventlist: mut<Slice<kevent>>, nevents: int32, timeout: timespec): int32;
export declare function host_processor_info(host: uint32, flavor: int32, out_processor_count: mut<Slice<uint32>>, out_processor_info: mut<Pointer<int32> | null>, out_processor_infoCnt: mut<Slice<uint32>>): int32;
export declare function munmap(addr: Pointer<uint8>, len: uint64): int32;
