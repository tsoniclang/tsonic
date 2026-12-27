function whole(all:mut<int32[4]>,one:mut<int32>):int32{return all[0]*10+one;}
function reverse(one:mut<int32>,all:mut<int32[4]>):int32{return one*10+all[1];}
export function run(input:int32):int32{
let values:int32[4]=[input,input+1,input+2,input+3];
let other:int32[4]=[input+10,input+11,input+12,input+13];
const first:int32=whole(other,values[2]);
const second:int32=reverse(values[3],other);
return first+second;
}