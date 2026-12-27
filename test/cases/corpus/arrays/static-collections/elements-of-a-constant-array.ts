const numbers:uint64[2]=comptime([0,9007199254740993]);
export function read(i:uint32):uint64{return numbers[i];}