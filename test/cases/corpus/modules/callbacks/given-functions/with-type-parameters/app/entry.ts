import { map } from "g";
export function f(): string[] { return map<int32, string>([1, 2], (x) => `${x}`); }