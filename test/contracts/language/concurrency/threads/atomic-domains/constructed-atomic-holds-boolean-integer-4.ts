import { Atomic } from "common:atomic";
function f<T extends Copy>(x: T): void { const a = new Atomic<T>(x.clone()); }
export function main(): void {}