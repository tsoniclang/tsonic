function reset(n:mut<int32|null>):boolean{n=null;return true;}
function take(a:boolean,b:int32):int32{if(a){return b;}return -1;}
function f(x:mut<int32|null>,y:mut<int32|null>):int32{
    if(x!==null){return take(reset(y),x);}
    return -1;
}
export function run(value:int32):int32{
    let a:int32|null=value;
    let b:int32|null=10;
    let r:int32=f(a,b);
    if(b===null){return r;}
    return -2;
}