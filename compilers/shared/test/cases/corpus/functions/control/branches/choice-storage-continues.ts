function f():int32{if(false??null??true)return 1;return 2;}
export function run():int32{return comptime(f())*10+f();}