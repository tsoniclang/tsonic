import assert from "node:assert/strict";
import { posix } from "node:path";

// Skip compile-time parameters. Nested types, defaults and function types can contain commas.
function parameters(lines, first) {
    const inputs = [];
    let text = "", depth = 0, began = false;
    for (let i = first; i < lines.length; i++) {
        for (const c of lines[i]) {
            if (depth === 0 && c === "(") began = true;
            if (began && depth === 1 && (c === "," || c === ")")) {
                const input = text.trim();
                if (input && !/^(?:(?:out|mut|var|deinit|ref|read) )?self(?:\s*:|$)/.test(input)) inputs.push(input);
                if (c === ")") return { inputs, last: i };
                text = "";
                continue;
            }
            if (began && depth > 0) text += c;
            if ("([{".includes(c)) depth++;
            if (")]}".includes(c)) depth--;
        }
        text += " ";
    }
    assert.fail("Unclosed parameters on line " + (first + 1));
}

// Only a declared native operation can have compiler-supplied arguments.
function count(inputs, declared) {
    if (!declared || inputs.length <= declared.length) return inputs.length;
    let skip = /^mut \w+\s*:\s*Loop$/.test(inputs[0]) ? 1 : 0;
    if (inputs.length - skip > declared.length && /^mut \w+\s*:/.test(inputs[skip])) skip++;
    return inputs.length - skip;
}

function target(file, name, files) {
    const relative = /^\.+/.exec(name)?.[0].length ?? 0;
    const stem = relative ? posix.join(posix.dirname(file), "../".repeat(relative - 1),
        name.slice(relative).replaceAll(".", "/")) : name.replaceAll(".", "/");
    const module = stem + ".mojo", init = posix.join(stem, "__init__.mojo");
    assert(!(files.has(module) && files.has(init)), "Ambiguous native module " + stem);
    return files.has(init) ? init : module;
}

function checkLibraries(file, clean, source) {
    const loader = file === "src/system/loader.mojo";
    const flags = [];
    const names = new Set(["OwnedDLHandle"]);
    for (const alias of clean.matchAll(/\bOwnedDLHandle\s+as\s+(\w+)/g)) names.add(alias[1]);
    for (const call of clean.matchAll(/\b(\w+)\s*(?=\()/g)) {
        if (!names.has(call[1])) continue;
        const { inputs } = parameters(clean.slice(call.index).split("\n"), 0);
        const line = clean.slice(0, call.index).split("\n").length;
        assert(loader, file + ":" + line + " must use system.loader.open_library");
        flags.push(inputs.at(-1)?.replaceAll(/\s/g, ""));
    }
    if (!loader) return;
    const lines = clean.split("\n").map(line => line.replaceAll(/\s/g, ""));
    assert(lines.includes("comptimeflags=RTLD.NOW|RTLD.NODELETE"), "Resolve immediately and keep libraries mapped");
    const guard = lines.indexOf("comptimeifCompilationTarget.is_linux()andnotis_defined[]():");
    assert(guard >= 0 && source.split("\n")[guard].includes('"TSONIC_SANITIZER_TEST"'),
        "Use RTLD_DEEPBIND on Linux outside sanitizer tests");
    assert(lines.includes("comptimedeepbind=0x8"), "Require the glibc RTLD_DEEPBIND flag");
    assert.deepEqual(flags, ["flags|deepbind", "flags"], "Check both loader branches");
}

export function mojo(file, source, files, check) {
    const base = file.replace(/(?:\/__init__)?\.mojo$/, "");
    const rules = JSON.parse(files.get(base + ".rules.json") ?? "{}");
    const links = new Set();
    const clean = source.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#.*$/gm,
        part => part.replace(/[^\n]/g, " "));
    checkLibraries(file, clean, source);
    const lines = clean.split("\n"), raw = source.split("\n"), types = [];
    for (let first = 0; first < lines.length; first++) {
        const line = lines[first], body = line.trimStart();
        if (!body) continue;
        const imported = /^(?:from|import)\s+([.\w]+)/.exec(body)?.[1];
        if (imported && (imported.startsWith(".") || imported.startsWith("src.") || imported.startsWith("test."))) {
            links.add(target(file, imported, files));
        }
        const indent = line.length - body.length;
        while (types.length && types.at(-1).indent >= indent) types.pop();
        const type = /^(?:struct|trait)\s+(\w+)/.exec(body);
        if (type) types.push({ name: type[1], indent });
        const method = /^def\s+(\w+)/.exec(body);
        if (!method) continue;
        const name = (types.length ? types.at(-1).name + "." : "") + method[1];
        const { inputs, last } = parameters(lines, first);
        let end = last + 1;
        while (end < lines.length && (!raw[end].trim() || raw[end].startsWith(" ".repeat(indent + 1)))) end++;
        while (end > last + 1 && !raw[end - 1].trim()) end--;
        const binding = name.replace(/\.__init__$/, ".constructor");
        check(name, first + 1, end - first, count(inputs, rules[binding]?.inputs));
    }
    return links;
}
