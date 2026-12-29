import { Match, literal } from "common:pattern";
import { replaceAll } from "common:text";
const p = /\d/;
export function run(t: string): string { return t.replaceAll(p, (m: Match): string => m.text() + "45".replaceAll(p, "z")); }