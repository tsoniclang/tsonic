import { Mutex } from "common:mutex";


    function id<T>(x:mut<T>):mut<T> { return x; }
    function f(m:Mutex<int32>, input:mut<int32>):mut<int32,input> { let a=m.lock(); return id(a.value); }export function main(): void {}