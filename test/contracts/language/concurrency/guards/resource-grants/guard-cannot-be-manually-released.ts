import { Mutex } from "common:mutex";

function f(m:Mutex<int32>):void { const a=m.lock(); }export function main(): void {}