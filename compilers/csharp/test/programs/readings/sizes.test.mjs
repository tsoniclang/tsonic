import assert from "node:assert/strict";
import { test } from "node:test";
import { checkReadingSizes } from "../../../../../tests/programs/comparisons/reading-sizes.mjs";
import { readings } from "./emit.mjs";
import { names } from "./sources.mjs";

// The printer gives a declaration and its closing brace the same indentation.
// Slice the original bytes, including the newline. Keep partial type parts distinct.
function declarations(project) {
    const result = new Map();
    for (const { path, text } of project.files) {
        if (!/^generated\/.+\/[^/]+\.cs$/.test(path)) {
            continue;
        }
        const lines = text.split(/(?<=\n)/);
        for (let i = 0; i < lines.length; ++i) {
            const head = lines[i].trim();
            const indent = lines[i].match(/^ */)[0];
            if (lines[i + 1]?.trim() !== "{" || !/^(?:\[|private |public |internal |static |void )/.test(head)) {
                continue;
            }
            const type = /\b(?:struct|class) @?(\w+)\b/.exec(head);
            const method = /\b(\w+)\([^()]*\)$/.exec(head);
            const name = (type ?? method)?.[1];
            if (!name || head.startsWith("internal static class ")) {
                continue;
            }
            let end = i + 2;
            while (end < lines.length && lines[end].trimEnd() !== indent + "}") {
                ++end;
            }
            assert.ok(end < lines.length, "missing closing brace of " + head);
            const key = type ? "type " + name : name;
            const copies = result.get(key) ?? [];
            copies.push(lines.slice(i, end + 1).join(""));
            result.set(key, copies);
        }
    }
    return result;
}

function spans(number, project) {
    const definitions = declarations(project);
    const rows = [];
    function include(name, label = name, parts = definitions.get(name)) {
        assert.ok(parts?.length, "missing declaration in reading " + number + " for " + label);
        const text = [...parts];
        const charged = new Set([name]);
        for (const part of text) {
            for (const [candidate, members] of definitions) {
                const helper = candidate.replace(/^type /, "");
                if (!/^(?:A|Ready|Items|F|E|D)\d+$/.test(helper) || charged.has(candidate)) {
                    continue;
                }
                if (!new RegExp("\\b" + helper + "\\b").test(part)) {
                    continue;
                }
                charged.add(candidate);
                text.push(...members);
            }
        }
        rows.push({ number, span: number + " · " + label, name: label, text });
    }
    if (number === 5) {
        include("accumulate");
        const local = definitions.get("add");
        const closures = [...definitions].filter(([key]) => /^F\d+$/.test(key));
        if (local) {
            include("add");
        } else {
            assert.equal(closures.length, 1, "expected one closure for add");
            include(closures[0][0], "add");
        }
    } else if (number === 11) {
        include("pending");
        include("type File", "File");
        include("File", "File constructor");
        include("close");
        include("visit");
    } else {
        include(number === 4 ? "retire" : names[number]);
    }
    return rows;
}

test("the fourteen typed body readings include their private helpers and fit the shared size limit", async () => {
    const projects = await readings();
    const rows = [...projects].flatMap(([number, project]) => spans(number, project));
    checkReadingSizes("csharp", rows);
});
