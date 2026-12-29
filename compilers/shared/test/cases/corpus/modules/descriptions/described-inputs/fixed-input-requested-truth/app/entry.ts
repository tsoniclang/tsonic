import { mode } from "files";
function get():boolean{return true;}export function f():void{mode(comptime(get()));}