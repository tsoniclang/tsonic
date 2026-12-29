import { find } from "common:text";
export function run(t: string, part: string): boolean {
    const pos = t.find("é");
    return pos !== null && pos.after(part) !== null;
}