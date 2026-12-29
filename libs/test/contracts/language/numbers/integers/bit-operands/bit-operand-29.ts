import { add } from "common:checked";
export function f(b: boolean): uint32 { return add(((b ? 1 : 0) | 2), (b ? 1 : 0)); }