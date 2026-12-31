const digits: string[16] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F"];

export function quoted(value: string): string {
    let parts: string[] = [];
    for (const character of value) {
        const code = character.code;
        if (code === 34) {
            parts.push('\\"');
        } else if (code === 92) {
            parts.push("\\\\");
        } else if (code >= 32 && code < 127) {
            parts.push(fromCode(code) ?? "");
        } else {
            let rest = code;
            let escaped = "";
            for (let i: uint32 = 0; i < 8; i += 1) {
                escaped = digits[rest % 16] + escaped;
                rest = rest >> 4;
            }
            parts.push("\\U" + escaped);
        }
    }
    return '"' + parts.join("") + '"';
}
