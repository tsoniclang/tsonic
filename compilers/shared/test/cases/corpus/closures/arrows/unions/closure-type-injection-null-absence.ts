export function run(n:int32):int32{
    const callback:((n:int32)=>int32)|null=x=>x+1;
    if(callback===null)return 0;
    return callback(n);
}