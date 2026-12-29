import { same } from "./native.ts";
export function run(): int32 { return same(1) + same(same(2)); }