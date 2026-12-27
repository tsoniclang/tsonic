function adder(n:int32):(x:int32)=>int32{return (x)=>x+n;}
export function run():int32{const n:int32=8;const f=adder(n);return f(4);}