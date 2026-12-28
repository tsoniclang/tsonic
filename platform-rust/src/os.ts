import { ARCH } from "std::env::consts";
import { available_parallelism } from "std::thread";

export class ReadCapacity implements ImplicitlyCopyable {}
export class ReadBootTime implements ImplicitlyCopyable {}
export class ReadLoad implements ImplicitlyCopyable {}
export type MachineQuery = ReadCapacity | ReadBootTime | ReadLoad;

export type Capacity = { bytes: int64 };
export type BootTime = { epochMicros: int64 };
export type Load = { one: int64, five: int64, fifteen: int64, scale: int64 };
export type VmPages = { free: int64, inactive: int64, purgeable: int64, size: int64 };

export type Account = { username: string, uid: int64, gid: int64, shell: string | null, home: string };
export type CpuSample = { model: string, speed: uint32, times: float64[5] };
export type InterfaceAddress = {
    owner: uint32,
    family: int32,
    address: string,
    netmask: string,
    mac: string,
    internal: boolean,
    scope: uint32 | null
};
export type Interfaces = { names: string[], rows: InterfaceAddress[] };

export function targetArchitecture(): string { return ARCH; }

export function processors(): uint32 {
    const count = available_parallelism();
    return uint32(count.get());
}
