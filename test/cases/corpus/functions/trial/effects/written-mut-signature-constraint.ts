function pick(op:(item:mut<int32>)=>void):int32{let value:int32=4;op(value);return value;}
function pick(op:(item:int32)=>void):int32{let value:int32=4;op(value);return value;}
export function run():int32{return pick((item:mut<int32>)=>{item=int32(item+int32(1));});}