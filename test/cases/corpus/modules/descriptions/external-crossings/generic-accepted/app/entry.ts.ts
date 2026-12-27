import { make } from "./native.ts";
function wrap<T>(): T { return make<T>(); }
export function run(): boolean { return wrap<int32>() === 1 && wrap<string>() === "a"; }