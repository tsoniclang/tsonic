import { literal } from "common:pattern";
import { find } from "common:text";
export function run(t: string): string {
    const m = /(?<y>a)/.find(t);
    if (m === null) return "none";
    return (m.group(1) ?? "-") + (m.group("y") ?? "-");
}