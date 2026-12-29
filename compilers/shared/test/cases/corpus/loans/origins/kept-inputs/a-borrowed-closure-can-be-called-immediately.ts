type Callback=()=>int32;
function now(f:owned<Callback>):int32{return f();}
export function run():int32{const n:int32=7;return now(()=>n);}