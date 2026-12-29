import assert from "node:assert/strict";
import { checkReadingSizes } from "../../../../../tests/programs/comparisons/reading-sizes.mjs";

// Top-level items in the printer start in column zero. Keep their attributes,
// physical newlines and complete bodies. File attributes belong to the module.
function items(file) {
    const result = [];
    let lines = [];
    for (const line of file.text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
        if (line.startsWith("#!") || (!lines.length && !line.trim())) {
            continue;
        }
        lines.push(line);
        if (line.startsWith("}") || (/^\w/.test(line) && /[};]\s*$/.test(line))) {
            result.push(lines.join(""));
            lines = [];
        }
    }
    assert.ok(!lines.join("").trim(), file.path);
    return result;
}

export function measured({ number, name, project }) {
    const module = project.files.find(file => file.path === "tsonic_program/m0.rs");
    const declarations = items(module);
    const types = project.files.find(file => file.path === "tsonic_types.rs");
    const named = new RegExp("^pub(?:\\(crate\\))? (?:async )?fn " + name + "\\b", "m");
    const text = declarations.filter(item => named.test(item));
    if (number === 11) {
        text.push(...declarations.filter(item => /^impl crate::tsonic_types::File \{/m.test(item)));
        text.push(...items(types).filter(item => /^(?:pub struct File |impl .* for File )/m.test(item)));
    } else {
        assert.equal(text.length, 1, name);
    }
    if (number === 5) {
        text.push(...declarations.filter(item => /fn closure_\d+\(/.test(item)));
        if (types) {
            text.push(...items(types).filter(item => /\b(?:Captures\d+|Function_\d+)\b/.test(item)));
        }
    }
    if (number === 10) {
        text.push(...declarations.filter(item => /fn produce_\w+\(/.test(item)));
    }
    assert.ok(text.length, name);
    return { number, name, text };
}

export function checkSizes(outputs, report) {
    return checkReadingSizes("rust", outputs.map(measured), report);
}
