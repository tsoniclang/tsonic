import { Mutex } from "common:mutex";
function f(): void { const m = new Mutex<int32>(1); let a = m.lock(); eatM(move(m)); }
function eatM(m: owned<Mutex<int32>>): void {}
export function main(): void {}