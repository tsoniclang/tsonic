function pair(left:int32,right:int32):int32{return left*10+right;}
export function run(v:int32):int32{
    let value:int32=v;
    return pair(value.clone(),move(value));
}