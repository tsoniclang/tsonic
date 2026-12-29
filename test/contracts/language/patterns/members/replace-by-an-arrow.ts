import { literal } from "common:pattern";
import { replace, replaceAll, toUppercase } from "common:text";
export function run(t: string): string { return t.replace(/a/, (m) => m.text().toUppercase()) + t.replaceAll(/a/, (m) => "x"); }