import { size } from "./native.ts";
import { Owner } from "files";
export function run(): int32 { return size<Owner>(); }