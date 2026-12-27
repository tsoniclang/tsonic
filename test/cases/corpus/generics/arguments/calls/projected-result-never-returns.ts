function call<T>(run:()=>T):T{return run();}
function stop():never{throw new Error("stop");}
function f():int32{try{call(stop);}catch{return 4;}return 3;}
export function run():int32{return comptime(f())*10+f();}