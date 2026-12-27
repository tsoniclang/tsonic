const signed:int32=1;const unsigned:uint32=1;const flag:boolean=false;const first=choose<signed>();const second=choose<unsigned>();const third=choose<flag>();const fourth=choose<false>();function choose<Signed extends comptime<int32>>():uint32{return uint32(1);}function choose<Unsigned extends comptime<uint32>>():uint32{return uint32(2);}function choose<Flag extends comptime<boolean>>():uint32{return uint32(3);}export function main(): void {}
export function readFirst():uint32{return first;}
export function readSecond():uint32{return second;}
export function readThird():uint32{return third;}
export function readFourth():uint32{return fourth;}