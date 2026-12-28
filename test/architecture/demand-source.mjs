// Read ets names and calls directly from source. Do not execute the supplier under review.
import { posix } from "node:path";

const lexeme = /(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60)|([$_\p{ID_Start}][$_\p{ID_Continue}]*)|(\S)/gu;

function read(text) {
    const tokens = [];
    for (const [, literal, word, punctuation] of text.matchAll(lexeme)) {
        if (literal) tokens.push(literal);
        else if (word || punctuation) tokens.push(word ?? punctuation);
    }
    return tokens;
}

function endOf(tokens, start) {
    const opening = tokens[start];
    const closing = new Map([["{", "}"], ["(", ")"], ["<", ">"]]).get(opening);
    let depth = 1;
    for (let i = start + 1; i < tokens.length; i++) {
        if (tokens[i] === opening) depth++;
        if (tokens[i] === closing && --depth === 0) return i;
    }
    throw new Error("Unterminated " + opening + " near " + tokens.slice(start, start + 5).join(" "));
}

function imports(tokens) {
    const bindings = new Map();
    for (let at = 0; at < tokens.length; at++) {
        if (tokens[at] !== "import" || tokens[at + 1] !== "{") continue;
        const end = endOf(tokens, at + 1);
        if (tokens[end + 1] !== "from") continue;
        const module = tokens[end + 2].slice(1, -1);
        for (let i = at + 2; i < end; i++) {
            if (tokens[i] === ",") continue;
            if (tokens[i] === "type") {
                while (i < end && tokens[i] !== ",") i++;
                continue;
            }
            const source = tokens[i];
            const name = tokens[i + 1] === "as" ? tokens[i += 2] : source;
            if (bindings.has(name)) throw new Error("Ambiguous import " + name);
            bindings.set(name, { source, module });
        }
        at = end + 2;
    }
    return bindings;
}

function argumentsAt(tokens, index) {
    if (tokens[index] !== "<") return index;
    return endOf(tokens, index) + 1;
}

function declaration(tokens, index) {
    const name = tokens[index + 1];
    const parameters = argumentsAt(tokens, index + 2);
    if (tokens[parameters] !== "(") throw new Error("Missing parameters for " + name);
    let start = endOf(tokens, parameters) + 1;
    while (start < tokens.length && tokens[start] !== "{" && tokens[start] !== ";") start++;
    const end = tokens[start] === "{" ? endOf(tokens, start) : start;
    let prefix = index - 1;
    while (["declare", "async"].includes(tokens[prefix])) prefix--;
    const exported = tokens[prefix] === "export";
    const body = tokens.slice(parameters + 1, end);
    return { name, exported, body, end };
}

function calls(tokens, names) {
    const used = new Set();
    for (let i = 0; i < tokens.length; i++) {
        const name = tokens[i];
        if (!names.has(name) || tokens[i - 1] === ".") continue;
        if (["let", "const", "function", "class"].includes(tokens[i - 1]) ||
            (tokens[i + 1] === ":" && ["(", ","].includes(tokens[i - 1]))) {
            throw new Error("Ambiguous shadowed binding " + name);
        }
        if (tokens[i + 1] !== "(" && tokens[i + 1] !== "<") continue;
        if (tokens[argumentsAt(tokens, i + 1)] === "(") used.add(name);
    }
    return used;
}

export function usesPlatform(text) {
    const tokens = read(text);
    return tokens.some((token, i) => ["from", "import"].includes(token) &&
        /^["'](platform:|@tsonic\/platform-)/.test(tokens[i + 1]));
}

export function consumer(text, local, module, key) {
    const tokens = read(text);
    const binding = imports(tokens).get(local);
    if (binding?.module !== "platform:" + module || binding.source !== key) return false;
    return calls(tokens, new Set([local])).has(local);
}

export function provided(text, binding, module, key) {
    const tokens = read(text);
    const call = calls(tokens, new Set([binding]));
    if (!call.has(binding)) return false;
    return tokens.some((token, i) => {
        if (token !== binding || tokens[i + 1] !== "(" || tokens[i - 1] === "function") return false;
        const params = tokens.slice(i + 2, endOf(tokens, i + 1));
        const references = params.filter(t => /^["']/.test(t)).map(t => t.slice(1, -1));
        return references.includes("platform:" + module) && references.includes(key);
    });
}

function targetName(prefix, module, item) {
    if (item.module.startsWith("host:")) return "host/" + item.module.slice(5) + "#" + item.source;
    if (item.module.startsWith("platform:")) return prefix + "/" + item.module.slice(9) + "#" + item.source;
    if (!item.module.startsWith(".")) return null;
    const path = posix.join(posix.dirname(module), item.module).replace(/\.ts$/, "");
    return prefix + "/" + path + "#" + item.source;
}

export function functions(prefix, module, text) {
    const tokens = read(text);
    for (let i = 0; i < tokens.length; i++) {
        if (["from", "import"].includes(tokens[i]) && /^["'](common:|@tsonic\/common)/.test(tokens[i + 1])) {
            throw new Error(prefix + "/" + module + " cannot depend on common");
        }
    }
    const bindings = imports(tokens);
    const rows = [];
    for (let pos = 0; pos < tokens.length; pos++) {
        if (tokens[pos] === "{") {
            pos = endOf(tokens, pos);
            continue;
        }
        if (tokens[pos] !== "function") continue;
        const row = declaration(tokens, pos);
        rows.push(row);
        pos = row.end;
    }
    const id = name => prefix + "/" + module + "#" + name;
    const names = new Map(rows.map(row => [row.name, id(row.name)]));
    for (const [local, item] of bindings) {
        const target = targetName(prefix, module, item);
        if (target) names.set(local, target);
    }
    return rows.map(row => ({
        id: id(row.name), exported: row.exported, key: module + "#" + row.name,
        edges: Array.from(calls(row.body, names), name => names.get(name))
    }));
}
