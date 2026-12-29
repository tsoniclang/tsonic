import { literal } from "common:pattern";
import { isEmpty, replaceAll } from "common:text";
export function run(t: string): string { return t.replaceAll(/a/, t.isEmpty() ? (m) => m.text() : ((m) => "x")); }