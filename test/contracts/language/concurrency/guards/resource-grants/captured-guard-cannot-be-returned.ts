import { Mutex } from "common:mutex";


    function f(m:Mutex<int32>):()=>int32 { let a=m.lock(); return () => a.value; }export function main(): void {}