import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

// The two library bridges use named declarations and positional calls.
// Ignore comments and quoted literals, including callback names in error text.
function plain(text) {
    return text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, token =>
        token[0] === "/" ? " " : '""',
    );
}

function close(text, start, left, right) {
    let depth = 1;
    for (let i = start + 1; i < text.length; i++) {
        if (text[i] === left) {
            depth++;
        }
        if (text[i] === right && !--depth) {
            return i;
        }
    }
    throw new Error("Incomplete " + text.slice(start - 20, start + 40));
}

function inputs(text, types = false) {
    const parts = [];
    let first = 0;
    const pairs = { "(": ")", "[": "]", "{": "}" };
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === ",") {
            parts.push(text.slice(first, i).trim());
            first = i + 1;
        } else if (pairs[char]) {
            i = close(text, i, char, pairs[char]);
        } else if (types && char === "<") {
            i = close(text, i, "<", ">");
        }
    }
    if (text.slice(first).trim()) {
        parts.push(text.slice(first).trim());
    }
    return parts;
}

function* ownedCallbacks(files, path, source) {
    const text = plain(source).replaceAll("=>", "→");
    const aliases = new Map(
        [...text.matchAll(/\btype\s+(\w+)(?:\s*<[^;]+?>)?\s*=\s*([^;]+);/g)].map(m => [m[1], m[2]]),
    );
    const imported = new Set();
    for (const m of source.matchAll(/^\s*import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+["']([^"']+)["']/gm)) {
        const target = plain(
            files.get(join(dirname(path), m[2].endsWith(".js") ? m[2].slice(0, -3) + ".d.ts" : m[2] + ".ts")) ?? "",
        );
        for (const item of m[1].split(",")) {
            const [origin, name = origin] = item
                .trim()
                .replace(/^type\s+/, "")
                .split(/\s+as\s+/);
            if (
                name &&
                !(path.endsWith(".d.ts") && m[2].includes("/node-types/")) &&
                !new RegExp("^\\s*export\\s+(?:declare\\s+)?class\\s+" + origin + "\\b", "m").test(target)
            ) {
                imported.add(name);
            }
        }
    }
    function callback(type, seen = new Set()) {
        if (type.includes("→")) {
            return true;
        }
        return type.split("|").some(part => {
            const name = part.match(/^[\s(]*(\w+)/)?.[1];
            assert(
                !imported.has(name),
                path + " uses imported " + name + " as an owned input. Declare its type locally.",
            );
            return aliases.has(name) && !seen.has(name) && callback(aliases.get(name), new Set([...seen, name]));
        });
    }
    function* declaration(name, text, start) {
        const parameters = inputs(text.slice(start + 1, close(text, start, "(", ")")), true);
        let index = 0;
        for (const parameter of parameters) {
            if (/^this\s*:/.test(parameter)) {
                continue;
            }
            const match = path.endsWith(".d.ts")
                ? parameter.match(/:\s*([\s\S]+)/)
                : parameter.match(/:\s*owned\s*<([\s\S]+)>/);
            if (match && callback(match[1])) {
                yield [name, index];
            }
            index++;
        }
    }
    for (const m of text.matchAll(/\bdeclare\s+function\s+(\w+)(?:<[^>]+>)?\s*\(/g)) {
        yield* declaration(m[1], text, m.index + m[0].length - 1);
    }
    for (const m of text.matchAll(/\bdeclare\s+class\s+(\w+)[^{]*\{/g)) {
        const start = m.index + m[0].length;
        const body = text.slice(start, close(text, start - 1, "{", "}"));
        for (const method of body.matchAll(/(?:^|;)\s*(?:(?:private|static)\s+)*(\w+)\s*\(/g)) {
            yield* declaration(m[1] + "." + method[1], body, method.index + method[0].length - 1);
        }
    }
}

// Follow named imports, exports and local helpers to the function which
// retains the callback. A forwarded name can differ from the declaration.
function implementation(files, path, name, seen = new Set()) {
    const text = files.get(path);
    if (!text || seen.has(path + ":" + name)) {
        return;
    }
    seen.add(path + ":" + name);
    let source = plain(text);
    let pattern = "(?:^|\\n)(?:export )?(?:async )?function " + name + "\\s*\\(";
    const [owner, member] = name.split(".");
    const cls = source.match(new RegExp("\\bclass " + owner + "\\s*\\{"));
    if (cls) {
        const at = cls.index + cls[0].length - 1;
        source = source.slice(at + 1, close(source, at, "{", "}"));
        pattern = "(?:^|\\n)\\s*(?:static )?" + (member ?? "constructor") + "\\s*\\(";
    }
    const found = source.match(new RegExp(pattern));
    if (found) {
        const start = found.index + found[0].length - 1;
        const end = close(source, start, "(", ")");
        const brace = source.indexOf("{", end);
        const args = inputs(source.slice(start + 1, end));
        return { path, args, body: source.slice(brace + 1, close(source, brace, "{", "}")) };
    }
    for (const m of text.matchAll(/^(?:export|import)\s+(?:\{([^}]+)\}|\*)\s+from\s+["'](\.[^"']+)["']/gm)) {
        const target = join(dirname(path), m[2]);
        for (const item of m[1]?.split(",") ?? [owner]) {
            const [from, to = from] = item.trim().split(/\s+as\s+/);
            if (to !== owner) {
                continue;
            }
            const result = implementation(files, target, member ? from + "." + member : from, seen);
            if (result) {
                return result;
            }
        }
    }
}

function reachesKeep(files, path, name, index, seen = new Set()) {
    const key = path + ":" + name + ":" + index;
    if (seen.has(key)) {
        return false;
    }
    seen.add(key);
    const fn = implementation(files, path, name);
    if (!fn?.args[index]) {
        return false;
    }
    const input = fn.args[index].split(/\s*=/)[0];
    for (const m of fn.body.matchAll(/(?<![.\w])(\w+)\s*\(/g)) {
        const start = m.index + m[0].length - 1;
        const args = inputs(fn.body.slice(start + 1, close(fn.body, start, "(", ")")));
        for (const [position, arg] of args.entries()) {
            if (arg !== input) {
                continue;
            }
            if (m[1] === "keep" && position === 0) {
                return true;
            }
            if (reachesKeep(files, fn.path, m[1], position, seen)) {
                return true;
            }
        }
        // Stream construction collects [name, callback, final] tuples.
        if (m[1] === "construct" && new RegExp('\\["",\\s*' + input + "\\s*[,\\]]").test(args[1])) {
            const factory = implementation(files, fn.path, "construct");
            if (
                /for\s*\(const \[\w+, callback, \w+\] of operations\)/.test(factory?.body) &&
                /\bkeep\(callback[,)]/.test(factory.body)
            ) {
                return true;
            }
        }
    }
    return false;
}

export function checkRetention(folder, synchronous) {
    const files = new Map();
    const unused = new Set(synchronous.keys());
    const failures = [];
    let checked = 0;
    for (const path of readdirSync(folder, { recursive: true })) {
        if (/\.(ts|mjs|js)$/.test(path)) {
            files.set(path, readFileSync(join(folder, path), "utf8"));
        }
    }
    for (const [path, source] of files) {
        if (!path.endsWith(".ts")) {
            continue;
        }
        for (const [name, index] of ownedCallbacks(files, path, source)) {
            checked++;
            const key = path + ":" + name + ":" + index;
            const module = path.endsWith(".d.ts") ? path.slice(0, -5) + ".js" : path.slice(0, -3) + ".mjs";
            if (reachesKeep(files, module, name, index)) {
                continue;
            }
            if (synchronous.get(key)?.trim()) {
                unused.delete(key);
            } else {
                failures.push(key);
            }
        }
    }
    assert(checked, "Expected owned callback inputs");
    assert.deepEqual(failures, [], "Owned callback inputs without keep or subscribe");
    assert.deepEqual([...unused], [], "Stale synchronous callback exceptions");
    console.log(checked + " owned callback inputs checked");
}
