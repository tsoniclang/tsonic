import { remainder } from "common:checked";
const remInt8=remainder(int8(-128), int8(-1));const remInt16=remainder(int16(-32768), int16(-1));const remInt32=remainder(int32(-2147483648), int32(-1));const remInt64=remainder(int64(-9223372036854775808), int64(-1));export function main(): void {}
export function readRemInt8():int8{return remInt8;}
export function readRemInt16():int16{return remInt16;}
export function readRemInt32():int32{return remInt32;}
export function readRemInt64():int64{return remInt64;}