import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
export function constant():int32{const a: int32[4]=[10,20,30,40];return a[3];}
export function dynamic(i:uint32):int32{const a: int32[4]=[10,20,30,40];return a[i];}
export function bounded(i:uint32):int32{const a: int32[4]=[10,20,30,40];const at=tryIndex<4>(i);if(at===null)return -1;return at.of(a);}