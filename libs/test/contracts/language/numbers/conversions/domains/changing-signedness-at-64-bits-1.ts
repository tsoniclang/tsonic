import { toInt64, toUint64 } from "common:checked";
const signed = toInt64(uint64(9223372036854775807));
const unsigned = toUint64(int64(9223372036854775807));
const wrappedSigned = int64(uint64(9223372036854775808));
const wrappedUnsigned = uint64(int64(-1));export function main(): void {}
export function readSigned():int64{return signed;}
export function readUnsigned():uint64{return unsigned;}
export function readWrappedSigned():int64{return wrappedSigned;}
export function readWrappedUnsigned():uint64{return wrappedUnsigned;}