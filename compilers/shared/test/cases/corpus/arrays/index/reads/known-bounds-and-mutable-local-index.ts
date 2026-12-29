const external:uint32=3;
export function run(input:int32):int32{
let values:int32[4]=[input,input+1,input+2,input+3];
const literal:int32=values[3];
const constant:int32=values[external];
const known:int32=values[uint32(1)+1];
const first:uint32=external;
const second:uint32=first;
const chained:int32=values[second];
let index:uint32=external;
const mutable:int32=values[index];
return literal+constant+known+chained+mutable;
}