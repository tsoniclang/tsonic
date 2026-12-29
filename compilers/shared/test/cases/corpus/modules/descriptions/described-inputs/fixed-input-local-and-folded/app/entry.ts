import { mode } from "files";
export function f():void{const v=2;mode(v);mode(1+1);mode(comptime(1+1));}