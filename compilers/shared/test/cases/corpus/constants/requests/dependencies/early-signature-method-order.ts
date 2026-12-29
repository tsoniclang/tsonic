class A { n(a: int32[k]): int32 { return a[0]; } }
function made(): uint32 { return uint32(new A().n([3])); }
const m: uint32 = made(); const k:uint32=1;
export function run():uint32{return m;}