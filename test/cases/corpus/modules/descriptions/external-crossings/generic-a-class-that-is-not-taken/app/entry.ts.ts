import { size } from "./native.ts";
import { Owner } from "files";
function wrap<T>(): int32 { return size<T>(); }
export function run(): int32 { return wrap<Owner>(); }