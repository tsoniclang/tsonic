import { literal } from "common:pattern";
import { split } from "common:text";
export function run(t: string): uint32 { return t.split(/,\s*/).len() + t.split("a").len(); }