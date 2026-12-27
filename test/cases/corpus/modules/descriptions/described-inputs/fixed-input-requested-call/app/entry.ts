import { mode } from "files";
function get():int32{return 2;}export function f():void{mode(comptime(get()));}