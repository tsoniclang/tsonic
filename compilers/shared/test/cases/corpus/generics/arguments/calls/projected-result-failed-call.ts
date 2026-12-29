function call<T>(run:()=>T):T{return run();}
function noop():void{throw new Error("x");}
function f():int32{try{call(noop);}catch{return 2;}return 3;}
export function run():int32{return comptime(f())*10+f();}