import { size } from "files";
function get():int32{return 1;}export function f(n:int32):void{size(comptime(get()));}