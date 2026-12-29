import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { let a = m.lock(); const k = (): void => { a.value; }; }
export function main(): void {}