const signed = checked(int64(uint64(9223372036854775807)));
const unsigned = checked(uint64(int64(9223372036854775807)));
const wrappedSigned = int64(uint64(9223372036854775808));
const wrappedUnsigned = uint64(int64(-1));export function main(): void {}
export function readSigned():int64{return signed;}
export function readUnsigned():uint64{return unsigned;}
export function readWrappedSigned():int64{return wrappedSigned;}
export function readWrappedUnsigned():uint64{return wrappedUnsigned;}