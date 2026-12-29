import { Mutex } from "common:mutex";


    function f(m:Mutex<int32>):void { let a = m.lock(); let b = m.lock(); }export function main(): void {}