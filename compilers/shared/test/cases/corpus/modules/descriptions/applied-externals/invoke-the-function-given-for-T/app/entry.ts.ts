import { invoke } from "./native.ts";
export function run(): int32 { return invoke<() => int32>(() => 23); }