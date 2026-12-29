import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { using a = missing; a.value; }
export function main(): void {}