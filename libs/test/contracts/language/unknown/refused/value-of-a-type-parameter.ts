import { Unknown } from "common:interop";
export function f<T extends Clone>(a: T): Unknown { return Unknown.from(a.clone()); }