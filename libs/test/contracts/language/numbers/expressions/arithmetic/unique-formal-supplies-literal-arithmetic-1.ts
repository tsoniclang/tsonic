import { add } from "common:checked";
function take(value:int8):void{} function demo(cb:(item:int8)=>void):void{take(1+2);cb(1+2);take(add(1, 2));}export function main(): void {}