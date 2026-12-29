import { closeSync, openSync, readSync } from "node:fs";
import { targets } from "./program.mjs";

const path = "tsonic.json",
    limit = 1024 * 1024;

function place(text, at) {
    const lines = text.slice(0, at).split(/\r\n?|\n/);
    return path + ":" + lines.length + ":" + (lines.at(-1).length + 1);
}

function finding(text, at, code, message) {
    throw Object.assign(new Error(place(text, at) + " " + code + " " + message), { status: 1 });
}

function read() {
    let file;
    try {
        file = openSync(path, "r");
    } catch (error) {
        if (error.code === "ENOENT") {
            return null;
        }
        throw error;
    }
    const bytes = Buffer.alloc(limit + 1);
    let size = 0;
    try {
        while (size <= limit) {
            const count = readSync(file, bytes, size, bytes.length - size);
            if (!count) {
                break;
            }
            size += count;
        }
    } finally {
        closeSync(file);
    }
    if (size > limit) {
        finding("", 0, "SET01", "The file exceeds 1 MiB.");
    }
    try {
        return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, size));
    } catch {
        finding("", 0, "SET01", "Expected UTF-8.");
    }
}

// Preserve field order, duplicate names and the UTF-16 position of every token.
function parse(text) {
    const token =
        /[ \r\n\t]*("(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"|true|false|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],:])/y;
    let at, word;
    function next() {
        const start = token.lastIndex;
        const match = token.exec(text);
        if (!match) {
            at = start + /^[ \r\n\t]*/.exec(text.slice(start))[0].length;
            if (at < text.length) {
                finding(text, at, "SET01", "Expected a settings value.");
            }
            word = "";
            return;
        }
        word = match[1];
        at = token.lastIndex - word.length;
    }
    function take(wanted) {
        if (word !== wanted) {
            finding(text, at, "SET01", "Expected " + wanted + ".");
        }
        next();
    }
    function string() {
        if (word[0] !== '"') {
            finding(text, at, "SET01", "Expected a field name.");
        }
        const value = JSON.parse(word);
        if (!value.isWellFormed()) {
            finding(text, at, "SET01", "Expected a pair of surrogates.");
        }
        next();
        return value;
    }
    function value(depth) {
        const start = at;
        if (word === "[" || word === "{") {
            if (depth === 64) {
                finding(text, at, "SET01", "There are more than 64 levels.");
            }
            const list = word === "[",
                end = list ? "]" : "}",
                items = list ? [] : new Map();
            next();
            if (word !== end) {
                for (;;) {
                    if (list) {
                        items.push(value(depth + 1));
                    } else {
                        const position = at,
                            key = string();
                        if (items.has(key)) {
                            finding(
                                text,
                                position,
                                "SET02",
                                "Duplicate field " + key + ".\n  related " + place(text, items.get(key).position),
                            );
                        }
                        take(":");
                        items.set(key, { position, ...value(depth + 1) });
                    }
                    if (word !== ",") {
                        break;
                    }
                    next();
                }
            }
            take(end);
            return { at: start, data: items };
        }
        if (word[0] === '"') {
            return { at: start, data: string() };
        }
        if (!/^[-\dtf]/.test(word)) {
            finding(text, at, "SET01", "Expected a settings value.");
        }
        next();
        return { at: start };
    }

    next();
    const root = value(0);
    if (word !== "") {
        finding(text, at, "SET01", "Expected the end of settings.");
    }
    return root;
}

export function configured() {
    const text = read();
    if (text === null) {
        return null;
    }
    const root = parse(text);
    if (!(root.data instanceof Map)) {
        finding(text, root.at, "SET03", "Expected an object.");
    }
    const field = root.data.get("targets");
    if (!field) {
        finding(text, root.at, "SET03", "The field targets is missing.");
    }
    const names = new Set();
    function add(name, at) {
        if (typeof name !== "string") {
            finding(text, at, "SET03", "The name of a target is a text.");
        }
        if (!targets.has(name)) {
            finding(text, at, "SET03", "Unknown target " + name + ".");
        }
        if (names.has(name)) {
            finding(text, at, "SET03", "The target " + name + " is there twice.");
        }
        names.add(name);
    }
    if (field.data instanceof Map) {
        for (const [name, row] of field.data) {
            add(name, row.position);
        }
    } else if (Array.isArray(field.data)) {
        for (const row of field.data) {
            add(row.data, row.at);
        }
    } else {
        finding(text, field.position, "SET03", "The field targets is a list of names or an object.");
    }
    if (!names.size) {
        finding(text, field.position, "SET03", "A package has at least one target.");
    }
    return [...names];
}
