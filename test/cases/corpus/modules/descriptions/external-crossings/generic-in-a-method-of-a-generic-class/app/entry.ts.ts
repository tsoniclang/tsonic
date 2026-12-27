import { size } from "./native.ts";
import { Owner } from "files";
class Box<T> { size(): int32 { return size<T>(); } }
export function run(): int32 { return new Box<Owner>().size(); }