function call<T>(b:boolean,run:()=>T):T{return b?run():run();}
function noop():void{}
function f():int32{call(false,noop);return 3;}
export function run():int32{return comptime(f())*10+f();}