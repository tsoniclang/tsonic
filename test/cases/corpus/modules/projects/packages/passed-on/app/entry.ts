import { int32 } from "lang:numbers";
import { now, Time } from "./b.ts"; export function f(a: Time): int32 { return now() + a.at(); }