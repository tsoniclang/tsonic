import { Index } from "common:index";
function write(values:mut<int32[4]>,index:uint32,slot:Index<4>):void{values[1]=2;values[index]+=1;slot.ofMut(values)+=1;}export function main(): void {}