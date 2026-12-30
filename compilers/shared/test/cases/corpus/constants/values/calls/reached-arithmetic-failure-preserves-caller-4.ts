import { wrappingAdd } from "lang:arithmetic";
const out=f(127);export function f(n:int8):int8{return wrappingAdd(n, 1);}export function main(): void {}
export function readOut():int8{return out;}