import { mode } from "files";
function get():string{return "2";}export function f():void{mode(comptime(get()));}