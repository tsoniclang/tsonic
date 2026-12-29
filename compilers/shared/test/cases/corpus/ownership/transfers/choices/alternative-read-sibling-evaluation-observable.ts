function peek(value:int32):int32{return value;}
function touch(value:mut<int32>):int32{value+=1;return value;}
function use(flag:boolean,value:mut<int32>):int32{
    let r:int32=peek(flag?value:touch(value));
    return r*10+value;
}
export function run(flag:boolean,n:int32):int32{
    let value:int32=n;
    return use(flag,value);
}