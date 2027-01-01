import { after, find } from "common:text";
export function run(t: string, part: string): boolean {
    const pos = t.find("é");
    return pos !== null && t.after(pos, part) !== null;
}
