import { literal } from "common:pattern";
import { replace, replaceAll } from "common:text";
export function run(t: string): string { return t.replace(/a/, "b") + t.replaceAll(/a/, "$&"); }