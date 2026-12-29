function read(values:(int32|null)[2]):int32{if(values[0]===null)return 0;return values[0];}
export function run(first:int32|null):int32{const values: (int32|null)[2]=[first,7];return read(values);}