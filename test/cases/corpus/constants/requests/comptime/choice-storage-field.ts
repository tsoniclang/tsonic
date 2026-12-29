function f(b:boolean):int32{const x={v:1};const y={v:2};return ((b?x:y).v).clone();}
export function run():int32{return comptime(f(true))*10+f(false);}