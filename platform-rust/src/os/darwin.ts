import type { Pointer } from "../pointers";

export declare function getloadavg(loadavg: mut<Slice<float64>>, nelem: int32): int32;
export declare function mach_host_self(): uint32;
export declare function sysconf(name: int32): int64;
export declare function host_statistics64(host_priv: uint32, flavor: int32, host_info64_out: Pointer<int32>, host_info64_outCnt: mut<Slice<uint32>>): int32;
export declare function host_processor_info(host: uint32, flavor: int32, out_processor_count: mut<Slice<uint32>>, out_processor_info: mut<Pointer<int32> | null>, out_processor_infoCnt: mut<Slice<uint32>>): int32;
export declare function munmap(addr: Pointer<uint8>, len: uint64): int32;
