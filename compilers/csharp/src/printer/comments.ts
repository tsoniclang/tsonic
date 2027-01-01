import type { Notes, Remark } from "../tree/notes.js";

// C# also terminates // at NEL, line separator and paragraph separator.
function line(item: Remark, declaration: boolean): string {
    const mark = declaration && item.doc ? "///" : "//";
    const text = item.text
        .replaceAll("\u0085", " ")
        .replaceAll("\u2028", " ")
        .replaceAll("\u2029", " ")
        .replaceAll("\r", " ")
        .replaceAll("\n", " ");
    return text.isEmpty() ? mark : mark + " " + text;
}

export function leading(lines: mut<string[]>, notes: Notes, indent: string, declaration: boolean): void {
    for (const item of notes.before) {
        lines.push(indent + line(item, declaration));
    }
}

export function trailing(notes: Notes, indent: string): string {
    let text = "";
    for (const item of notes.after) {
        text += (text.isEmpty() ? " " : "\n" + indent) + line(item, false);
    }
    return text;
}
