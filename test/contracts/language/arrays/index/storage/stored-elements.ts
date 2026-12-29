import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
function write(values:mut<int32[4]>,index:uint32,slot:Index<4>):void{values[1]=2;values[index]+=1;slot.ofMut(values)+=1;}
export function run(index:uint32,bounded:uint32,read:uint32):int32{const slot=tryIndex<4>(bounded);if(slot===null)return -1;let a: int32[4]=[10,20,30,40];write(a,index,slot);return a[read];}