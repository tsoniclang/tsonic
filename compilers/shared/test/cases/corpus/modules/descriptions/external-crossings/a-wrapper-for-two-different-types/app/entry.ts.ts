import { same } from "./native.ts";
function wrap<T>(x: owned<T>): origins<T, x> { return same<T>(move(x)); }
export function run(): int32 { return wrap<boolean>(true) ? wrap<int32>(19) : 0; }