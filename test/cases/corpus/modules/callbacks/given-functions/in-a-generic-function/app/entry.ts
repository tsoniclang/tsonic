import { map } from "g";
export function f<T extends Copy>(list: Slice<T>): string[] { return map<T, string>(list, (x) => "a"); }
export function g(): string[] { return f<int32>([1]); }