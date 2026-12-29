import { shiftLeft } from "common:checked";
const positive=shiftLeft(int8(63), 1);const negative=shiftLeft(int8(-64), 1);export function main(): void {}
export function readPositive():int8{return positive;}
export function readNegative():int8{return negative;}