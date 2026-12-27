function consume(callback:(left:int32,right:boolean)=>int32):int32{
    return callback(4, true);
}
export function run():int32{
    return consume((left, right:boolean,) => left + 1);
}