import { Match, literal } from "common:pattern";
import { replaceAll } from "common:text";
const p = /\d/;
function stop(): string { throw new Error("own"); }
export function run(t: string): string { let r = ""; try { r = t.replaceAll(p, (m: Match): string => stop()); } catch { r = "caught "; } return r + t.replaceAll(p, "z"); }