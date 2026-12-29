import { Mutex } from "common:mutex";
function f(): void { let m = new Mutex<int32>(1); let a = m.lock(); m = new Mutex<int32>(2); }
export function main(): void {}