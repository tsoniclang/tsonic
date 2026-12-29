import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { while (ask()) { let a = m.lock(); } }
function ask(): boolean { return true; }
export function main(): void {}