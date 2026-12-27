function at<N extends comptime<uint32>>(values:int32[4]):int32{return values[N];}
export function run(input:int32):int32{
let values:int32[4]=[input,input+1,input+2,input+3];
return at<3>(values);
}