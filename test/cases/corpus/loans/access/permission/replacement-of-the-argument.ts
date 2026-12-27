function replace(item:(mut<int32>)):void{item=4;}
export function run():int32{let value:int32=1;replace((value));return value;}