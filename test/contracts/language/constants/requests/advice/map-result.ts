import { Map } from "common:collections";
function g(): Map<int32, int32> { return new Map<int32, int32>(); } export function f(): void { const a = comptime(g()); }