import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { let a = m.lock(); (a).value = 3; }
export function main(): void {}