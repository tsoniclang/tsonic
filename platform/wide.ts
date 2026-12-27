// Whole numbers of any size.
import { NumericBits } from "@platform/bits";

export declare class Wide {}

declare function wideWords(high: uint32, low: uint32): Wide;
declare function highWord(value: Wide): uint32;
export declare function wideWord(word: uint32): Wide;
export declare function truncateWide(value: float64): Wide | null;
export declare function appendDigit(target: mut<Wide>, radix: uint32, digit: uint32): void;
export declare function addWide(left: Wide, right: Wide): Wide;
export declare function subtractWide(left: Wide, right: Wide): Wide;
export declare function multiplyWide(left: Wide, right: Wide): Wide;
export declare function quotientWide(left: Wide, right: Wide): Wide;
export declare function remainderWide(left: Wide, right: Wide): Wide;
export declare function andWide(left: Wide, right: Wide): Wide;
export declare function orWide(left: Wide, right: Wide): Wide;
export declare function xorWide(left: Wide, right: Wide): Wide;
export declare function invertWide(value: Wide): Wide;
export declare function negateWide(value: Wide): Wide;
export declare function shiftLeftWide(value: Wide, count: uint32): Wide;
export declare function shiftRightWide(value: Wide, count: uint32): Wide;
export declare function signedWide(value: Wide, width: uint32): Wide;
export declare function unsignedWide(value: Wide, width: uint32): Wide;
export declare function compareWide(left: Wide, right: Wide): int32;
export declare function wideLength(value: Wide): uint32;
export declare function lowWord(value: Wide): uint32;

export function wideInteger(bits: NumericBits): Wide { return wideWords(bits.high, bits.low); }

export function wideBits(value: Wide): NumericBits { return new NumericBits(highWord(value), lowWord(value)); }
