import { after, find, slice } from "common:text";
export function run(text: string): string | null {
    const open = text.find("{{");
    if (open === null) return null;
    const from = text.after(open, "{{");
    if (from === null) return null;
    const to = text.find("}}", from);
    return to === null ? null : text.slice(from, to);
}
