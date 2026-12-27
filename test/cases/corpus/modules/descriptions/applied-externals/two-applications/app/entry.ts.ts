import { make } from "./native.ts";
export function run(): boolean { const n = make<int32>(); return n === 1 && make<string>() === "a"; }