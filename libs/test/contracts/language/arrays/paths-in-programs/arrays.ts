import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
function next(count:mut<uint32>):uint32 {
    const result=count;
    count+=1;
    return result;
}
export function run(i:uint32):int32 {
    let count:uint32=0;
    let row:int32[3]=[2,3,4];
    row[next(count)] += 8;
    const proof=tryIndex<3>(i);
    return proof===null ? -1 : proof.of(row)*10 + int32(count);
}