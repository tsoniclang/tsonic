import assert from "node:assert/strict";

// Skip the compile-time parameters. A type, a default or a function type can contain further commas.
function parameters(lines, first) {
    let input = "",
        depth = 0,
        began = false,
        count = 0;
    for (let i = first; i < lines.length; i++) {
        const line = lines[i].replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#.*$/g, "");
        for (const c of line) {
            if (depth === 0 && c === "(") {
                began = true;
            }
            if (began && depth === 1 && (c === "," || c === ")")) {
                if (input.includes(":")) {
                    count++;
                }
                if (c === ")") {
                    return { count, last: i };
                }
                input = "";
                continue;
            }
            if (began && depth === 1) {
                input += c;
            }
            if ("([{".includes(c)) {
                depth++;
            }
            if (")]}".includes(c)) {
                depth--;
            }
        }
    }
    assert.fail("No end of the parameter list on line " + (first + 1));
}

export function checkMojo(file, text) {
    const lines = text.split("\n");
    for (let first = 0; first < lines.length; first++) {
        const found = /^( *)def \w+/.exec(lines[first]);
        if (!found) {
            continue;
        }
        const { count, last } = parameters(lines, first);
        let end = last + 1;
        while (end < lines.length && (!lines[end].trim() || lines[end].startsWith(found[1] + " "))) {
            end++;
        }
        while (end > last + 1 && !lines[end - 1].trim()) {
            end--;
        }
        const where = file + ":" + (first + 1);
        assert.ok(count <= 5, where + " has " + count + " inputs");
        assert.ok(end - first <= 120, where + " spans " + (end - first) + " lines");
    }
}
