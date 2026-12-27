import { mode } from "files";
function get():int32{return 2;}const value:int32=get();export function run():void{mode(value);}