import { Arc } from "common:arc";


    function use(x:owned<Arc<int32>>):void {}
    function f():void { const s = new Arc<int32>(1); use(s); }export function main(): void {}