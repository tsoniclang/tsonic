function f():int32{
  if(comptime(true||1/0===0)){return 7;}
  
}
export function run():int32{return f();}