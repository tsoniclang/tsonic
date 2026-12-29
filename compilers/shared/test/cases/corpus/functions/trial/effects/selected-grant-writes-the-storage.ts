function choose(op:(item:mut<int32>)=>void,mode:int32):int32{let x:int32=mode;op(x);return x;}
function choose(op:(item:int32)=>void,enabled:boolean):int32{return -1;}
export function run():int32{return choose(item=>{item+=int32(2);},int32(1));}