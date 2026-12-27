export function run(n:int32):int32{
    const callback:((n:int32)=>int32)|undefined=x=>x+1;
    if(callback===undefined)return 0;
    return callback(n);
}