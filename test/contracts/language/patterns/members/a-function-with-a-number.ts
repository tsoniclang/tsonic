import { literal } from "common:pattern";
import { replaceAll } from "common:text";
export function run(t: string): string { return t.replaceAll(/a/, (m) => 5); }