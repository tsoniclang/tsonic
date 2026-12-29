export function asUint8(value:float64):uint8 { return uint8(value); }
export function asInt8(value:float64):int8 { return int8(value); }
const zero = asUint8(-0.875);
const minimum = asInt8(-128.99);
const ceiling = asUint8(255.999);
const maximum = asInt8(127.999);
const largestSigned = int64(9223372036854774784.0);
const largestUnsigned = uint64(18446744073709549568.0);export function main(): void {}
export function readZero():uint8{return zero;}
export function readMinimum():int8{return minimum;}
export function readCeiling():uint8{return ceiling;}
export function readMaximum():int8{return maximum;}
export function readLargestSigned():int64{return largestSigned;}
export function readLargestUnsigned():uint64{return largestUnsigned;}