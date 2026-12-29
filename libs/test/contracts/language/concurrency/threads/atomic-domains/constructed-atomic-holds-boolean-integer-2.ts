import { Atomic } from "common:atomic";
function f(): void { const a = new Atomic<string>("x"); }
export function main(): void {}