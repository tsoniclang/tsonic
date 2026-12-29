import { int32 } from "lang:numbers";
export function f(): int32 { return now() + new Clock().at(); }