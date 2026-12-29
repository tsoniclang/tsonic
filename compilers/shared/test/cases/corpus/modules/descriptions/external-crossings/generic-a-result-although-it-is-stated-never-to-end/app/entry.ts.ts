import { make } from "./native.ts";
function wrap<T>(): T { return make<T>(); }
export function run(): int32 { return wrap<int32>(); }