import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { let a = missing; a.value; }
export function main(): void {}