import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { m.lock; m.value; }
export function main(): void {}