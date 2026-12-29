import { Copy } from "lang:capabilities";
type Single = | int32;
        function first(a:Single,b:int32):borrow<int32, | a | b>{return a;}
        function same<T extends & Copy>(arg:T):T {return arg;}
        function useValue():void{
            const callback: | ((v:Single)=>int32) | null = x=>x;
            same<| int32>(1);
        }export function main(): void {}