import { count as Size } from "./bridge";
function convert(input:uint32):Size{return Size(input);}
export function run(x:int32):int32{return int32(convert(uint32(x)));}