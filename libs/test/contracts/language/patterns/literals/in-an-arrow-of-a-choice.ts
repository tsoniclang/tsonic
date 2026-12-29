import { literal } from "common:pattern";
import { isEmpty } from "common:text";
export function run(t: string): boolean { const f: (x: string) => boolean = t.isEmpty() ? (x): boolean => /[:)]/.test(x) && `${/[}:]/.test(x)}` === "true" : (x) => x === ""; return f(t); }