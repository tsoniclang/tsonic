import { Mutex } from "common:mutex";


    function f(m:Mutex<int32>):mut<int32,m> { let a=m.lock(); return a.value; }export function main(): void {}