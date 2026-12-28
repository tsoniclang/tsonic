import type { PatternLiteral } from "../tree/expression.js";

const digits: string[16] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F"];

export function quoted(value: string): string {
    let parts: string[] = [];
    for (const character of value) {
        const code = character.code;
        if (code === 34) parts.add("\\\"");
        else if (code === 92) parts.add("\\\\");
        else if (code >= 32 && code < 127) parts.add(string.fromCode(code) ?? "");
        else {
            let rest = code;
            let escaped = "";
            for (let i: uint32 = 0; i < 8; i += 1) {
                escaped = digits[rest % 16] + escaped;
                rest = rest >> 4;
            }
            parts.add("\\U" + escaped);
        }
    }
    return "\"" + parts.join("") + "\"";
}

export function textData(literals: Map<uint32, string>, patterns: Map<uint32, PatternLiteral>): string {
    let lines: string[] = ["namespace Tsonic.Generated;\nusing global::Tsonic.Runtime;", "internal static class Data", "{"];
    for (const entry of literals) lines.add(`    internal static readonly global::Tsonic.Runtime.Text S${entry.key} = global::Tsonic.Runtime.Text.Literal(${quoted(entry.value)});`);
    for (const entry of patterns) {
        const pattern = entry.value;
        const args = `${quoted(pattern.value)}, ${pattern.fold}, ${pattern.lines}, ${pattern.dot}`;
        lines.add(`    internal static readonly global::Tsonic.Runtime.Pattern P${entry.key} = new(${args});`);
    }
    lines.add("}");
    return lines.join("\n") + "\n";
}
