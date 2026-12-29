import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { const k = (): void => { let a = m.lock(); }; let b = m.lock(); k(); }
export function main(): void {}