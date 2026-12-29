function view(first:int32,second:int32):int32{return first*10+second;}
function pair(first:mut<int32>,second:mut<int32>):int32{return first+second;}
export function run(input:int32):int32{
let values:int32[4]=[input,input+1,input+2,input+3];
const index:uint32=uint32(input);
const shared:int32=view(values[index],values[index]);
const folded:int32=pair(values[1+1],values[3]);
return shared+folded;
}