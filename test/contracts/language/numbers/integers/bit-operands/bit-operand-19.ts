import { shiftLeft } from "common:checked";
export function f(b: boolean): uint32 { return shiftLeft((b ? 1 : 0), 2); }