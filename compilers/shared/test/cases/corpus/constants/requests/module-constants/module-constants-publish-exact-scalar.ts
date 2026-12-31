import { wrappingAdd } from "lang:arithmetic";
export const limit:uint64 = 18446744073709551615;
const negative: int32 = ((-2147483648))
const tiny:float32 = 1.401298464324817e-45;
const sign:float64 = -0.0;
const title = "a\u0062";
const absent = null;
const count = wrappingAdd(limit,1);
const ok = count === 0 && title === "ab";
const selected: int8 | string = int8(1);
const bounded = wrappingAdd(int8(127),1);
const maybe:int32|null = null;
const chosen = maybe ?? negative;export function main(): void {}
export function readLimit():uint64{return limit;}
export function readNegative():int32{return negative;}
export function readTiny():float32{return tiny;}
export function readSign():float64{return sign;}
export function readTitle():string{return title;}
export function readCount():uint64{return count;}
export function readOk():boolean{return ok;}
export function readBounded():int8{return bounded;}
export function readChosen():int32{return chosen;}