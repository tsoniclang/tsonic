function pair(first:owned<int32>,second:mut<int32>):int32{second=9;return first;}
export function run():int32{let value:int32=2;const old=pair(value,value);return old*10+value;}