import { Index } from "common:index";
export function constant():int32{const a: int32[4]=[10,20,30,40];return a[3];}
export function dynamic(i:uint32):int32{const a: int32[4]=[10,20,30,40];return a[i];}
export function bounded(i:uint32):int32{const a: int32[4]=[10,20,30,40];const at=Index.from<4>(i);if(at===null)return -1;return at.of(a);}