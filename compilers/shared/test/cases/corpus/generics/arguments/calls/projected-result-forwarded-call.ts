function invoke<T>(run:()=>T):T{return run();}
function call<T>(run:()=>T):T{return invoke(run);}
function noop():void{}
function f():int32{call(noop);return 4;}
export function run():int32{return comptime(f())*10+f();}