import { int32 } from "lang:numbers";
export function f(c: Clock): int32 { return c.at() + new Clock().at() + Clock.of().at(); }