import { Match, literal } from "common:pattern";
import { replaceAll } from "common:text";
export function run(t: string): string { return t.replaceAll(/(?<n>\d)(x)?/, (m: Match): string => { const x = m.group(2); return "<" + (m.group("n") ?? "") + (x === null ? "" : "!") + ">"; }); }