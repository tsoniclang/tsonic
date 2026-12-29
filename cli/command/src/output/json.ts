// JSON strings, lists of strings and lists of already written objects.
import { List, rowAt, rowCount } from "@platform/list";

const digits: string[16] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "a", "b", "c", "d", "e", "f"];

// A text of JSON.
export function quoted(text: string): string {
    let parts: string[] = [];
    for (const character of text) {
        const code = character.code;
        if (code === char('"').code) {
            parts.push('\\"');
        } else if (code === char("\\").code) {
            parts.push("\\\\");
        } else if (code >= 32) {
            parts.push(fromCode(code) ?? "");
        } else {
            parts.push(`\\u00${code >= 16 ? "1" : "0"}${digits[code % 16]}`);
        }
    }
    return `"${parts.join("")}"`;
}

export function texts(rows: List<string>): string {
    let parts: string[] = [];
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        parts.push(quoted(rowAt(rows, position)));
    }
    return `[${parts.join(", ")}]`;
}

export function listed(rows: Slice<string>): string {
    return rows.len() === 0 ? "[]" : `[\n    ${rows.join(",\n    ")}\n  ]`;
}
