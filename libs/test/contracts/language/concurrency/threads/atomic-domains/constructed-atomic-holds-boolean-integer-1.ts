import { Atomic } from "common:atomic";
function f(): void { const a = new Atomic<boolean>(true); }
export function main(): void {}