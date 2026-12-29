import { literal } from "common:pattern";
import { find, slice } from "common:text";
export function run(t: string, name: string, number: uint32): string {
    const m = /(?<first>a)?(?<second>b)/.find(t);
    if (m === null) return "none";
    try {
        const start = m.groupStart(name);
        const end = m.groupEnd(number);
        return start === null || end === null ? "absent" : t.slice(start, end);
    } catch { return "missing"; }
}