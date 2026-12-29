function keep(x:int32|boolean|string, flag:boolean):int32|boolean{
    if(flag){if(!is<int32>(x))return false;}
    else {if(!is<boolean>(x)) return false;}
    return x;
}
export function run(x:int32, flag:boolean):int32{
    let r = keep(x, flag);
    if(is<int32>(r)){return r;}
    return -1;
}