function makeValue():int32{return 4;}
function take(input:owned<int32>,writer:mut<int32>):int32{writer+=1;return input*10+writer;}
export function run(flag:boolean,n:int32):int32{
    let value:int32=n;
    let r:int32=take(flag?value.clone():makeValue(),value);
    value+=5;
    return r+value;
}