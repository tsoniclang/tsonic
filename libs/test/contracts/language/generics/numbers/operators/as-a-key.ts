import { Map } from "common:collections";
export function f<T extends int32 | int8>(x: T): void { const m = new Map<T, int32>(); }