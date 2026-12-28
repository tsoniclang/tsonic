import type { kevent, timespec } from "libc";

export declare function kqueue(): int32;
export declare function fcntl(fd: int32, cmd: int32, extra: int32): int32;
export declare function kevent_(kq: int32, changelist: Slice<kevent>, nchanges: int32, eventlist: mut<Slice<kevent>>, nevents: int32, timeout: timespec): int32;
