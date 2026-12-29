// Read ets names and calls directly from source. Do not execute the supplier under review.

const lexeme =
    /(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60)|([$_\p{ID_Start}][$_\p{ID_Continue}]*)|(\S)/gu;

function read(text) {
    const tokens = [];
    for (const [, literal, word, punctuation] of text.matchAll(lexeme)) {
        if (literal) {
            tokens.push(literal);
        } else if (word || punctuation) {
            tokens.push(word ?? punctuation);
        }
    }
    return tokens;
}

function endOf(tokens, start) {
    const opening = tokens[start];
    const closing = new Map([
        ["{", "}"],
        ["(", ")"],
        ["<", ">"],
    ]).get(opening);
    let depth = 1;
    for (let i = start + 1; i < tokens.length; i++) {
        if (tokens[i] === opening) {
            depth++;
        }
        if (closing === ">" && tokens[i - 1] === "=") {
            continue;
        }
        if (tokens[i] === closing && --depth === 0) {
            return i;
        }
    }
    throw new Error("Unterminated " + opening + " near " + tokens.slice(start, start + 5).join(" "));
}

function imports(tokens, types = false) {
    const bindings = new Map();
    for (let at = 0; at < tokens.length; at++) {
        if (tokens[at] !== "import") {
            continue;
        }
        if (types && tokens[at + 1] === "type") {
            at++;
        }
        if (tokens[at + 1] !== "{") {
            continue;
        }
        const end = endOf(tokens, at + 1);
        if (tokens[end + 1] !== "from") {
            continue;
        }
        const module = tokens[end + 2].slice(1, -1);
        for (let i = at + 2; i < end; i++) {
            if (tokens[i] === ",") {
                continue;
            }
            if (tokens[i] === "type" && types) {
                i++;
            } else if (tokens[i] === "type") {
                while (i < end && tokens[i] !== ",") {
                    i++;
                }
                continue;
            }
            const source = tokens[i];
            const name = tokens[i + 1] === "as" ? tokens[(i += 2)] : source;
            if (bindings.has(name)) {
                throw new Error("Ambiguous import " + name);
            }
            bindings.set(name, { source, module });
        }
        at = end + 2;
    }
    return bindings;
}

function argumentsAt(tokens, index) {
    if (tokens[index] !== "<") {
        return index;
    }
    return endOf(tokens, index) + 1;
}

function calls(tokens, names) {
    const used = new Set();
    for (let i = 0; i < tokens.length; i++) {
        const name = tokens[i];
        if (!names.has(name) || tokens[i - 1] === ".") {
            continue;
        }
        if (
            ["let", "const", "function", "class"].includes(tokens[i - 1]) ||
            (tokens[i + 1] === ":" && ["(", ","].includes(tokens[i - 1]))
        ) {
            throw new Error("Ambiguous shadowed binding " + name);
        }
        if (tokens[i + 1] !== "(" && tokens[i + 1] !== "<") {
            continue;
        }
        if (tokens[argumentsAt(tokens, i + 1)] === "(") {
            used.add(name);
        }
    }
    return used;
}

export function usesPlatform(text) {
    const tokens = read(text);
    return tokens.some(
        (token, i) => ["from", "import"].includes(token) && /^["'](platform:|@tsonic\/platform-)/.test(tokens[i + 1]),
    );
}

function typed(tokens, colon, type) {
    let at = colon + 1;
    if (["mut", "owned", "borrow"].includes(tokens[at]) && tokens[at + 1] === "<") {
        at += 2;
    }
    return tokens[at] === type && ["<", ",", ")", ";", ">", "="].includes(tokens[at + 1]);
}

function invokes(tokens, offset, method) {
    return tokens[offset] === "." && tokens[offset + 1] === method && tokens[argumentsAt(tokens, offset + 2)] === "(";
}

function classUse(tokens, start, type, method) {
    const end = endOf(tokens, start);
    const fields = new Set();
    const bodies = [];
    for (let i = start + 1; i < end; i++) {
        if (tokens[i] === "(") {
            i = endOf(tokens, i);
        } else if (tokens[i] === "{") {
            bodies.push(i);
            i = endOf(tokens, i);
        } else if (tokens[i] === ":" && tokens[i - 1] !== ")" && typed(tokens, i, type)) {
            fields.add(tokens[i - 1]);
        }
    }
    for (const opening of bodies) {
        const closing = endOf(tokens, opening);
        for (let i = opening + 1; i < closing; i++) {
            if (
                tokens[i] === "this" &&
                tokens[i + 1] === "." &&
                fields.has(tokens[i + 2]) &&
                invokes(tokens, i + 3, method)
            ) {
                return true;
            }
        }
    }
    return false;
}

function parameterUse(tokens, start, type, method) {
    const end = endOf(tokens, start);
    const names = new Set();
    for (let i = start + 1; i < end; i++) {
        if (tokens[i] === "(") {
            i = endOf(tokens, i);
        } else if (tokens[i] === ":" && typed(tokens, i, type)) {
            names.add(tokens[i - 1]);
        }
    }
    if (names.size === 0) {
        return false;
    }
    let body = end + 1;
    while (body < tokens.length && ![";", "{", "="].includes(tokens[body])) {
        body++;
    }
    if (tokens[body] !== "{") {
        return false;
    }
    const closing = endOf(tokens, body);
    let used = false;
    for (let i = body + 1; i < closing; i++) {
        if (!names.has(tokens[i]) || tokens[i - 1] === ".") {
            continue;
        }
        if (["let", "const", "function"].includes(tokens[i - 1]) || tokens[i + 1] === ":") {
            return false;
        }
        if (invokes(tokens, i + 1, method)) {
            used = true;
        }
    }
    return used;
}

function methodUse(tokens, type, method) {
    for (let i = 0; i < tokens.length; i++) {
        if (tokens[i] === "class") {
            const body = tokens.indexOf("{", i + 1);
            if (body >= 0 && classUse(tokens, body, type, method)) {
                return true;
            }
        }
        if (tokens[i] === "function") {
            const parameters = argumentsAt(tokens, i + 2);
            if (tokens[parameters] === "(" && parameterUse(tokens, parameters, type, method)) {
                return true;
            }
        }
    }
    return false;
}

// An ordinary function can hide a platform import from a target with
// its own body. Require the contract signature and a single direct call.
function forwardingFunction(tokens, module, key, { inputs, result }) {
    if (key.includes(".")) {
        return false;
    }
    const bindings = imports(tokens);
    const parameters = inputs.map(
        ({ name, mode, type }) => name + ": " + (mode === "read" ? type : mode + "<" + type + ">"),
    );
    const args = inputs.map(({ name, mode }) => (mode === "owned" ? "move(" + name + ")" : name));
    const header = read("export function " + key + "(" + parameters.join(", ") + "): " + result + " {");
    if (result !== "void") {
        header.push("return");
    }
    const tail = read("(" + args.join(", ") + "); }");
    let found = false;
    for (let i = 0; i < tokens.length; i++) {
        if (tokens[i] === "{") {
            i = endOf(tokens, i);
            continue;
        }
        if (tokens[i] !== "export" || tokens[i + 1] !== "function" || tokens[i + 2] !== key) {
            continue;
        }
        if (found || !header.every((token, j) => tokens[i + j] === token)) {
            return false;
        }
        const at = i + header.length;
        const callee = tokens[at];
        const binding = bindings.get(callee);
        if (
            callee === key ||
            inputs.some(input => input.name === callee) ||
            binding?.module !== "platform:" + module ||
            binding.source !== key
        ) {
            return false;
        }
        if (!tail.every((token, j) => tokens[at + 1 + j] === token)) {
            return false;
        }
        found = true;
    }
    return found;
}

// A target file can forward a named operation. Its public binding must
// lead to the exact same declaration in every selected host.
export function forwards(text, module, key, row) {
    const tokens = read(text);
    if (tokens[0] !== "export" || tokens[1] !== "{") {
        return forwardingFunction(tokens, module, key, row);
    }
    const end = endOf(tokens, 1);
    if (tokens[end + 1] !== "from" || tokens[end + 2]?.slice(1, -1) !== "platform:" + module) {
        return false;
    }
    if (tokens.length !== end + 3 && !(tokens.length === end + 4 && tokens[end + 3] === ";")) {
        return false;
    }
    const binding = key.split(".")[0];
    const seen = new Set();
    let found = false;
    for (let i = 2; i < end; i++) {
        const typeOnly = tokens[i] === "type";
        if (typeOnly) {
            i++;
        }
        const name = tokens[i];
        if (!/^[$_a-zA-Z][$_a-zA-Z0-9]*$/.test(name) || seen.has(name)) {
            return false;
        }
        seen.add(name);
        if (!typeOnly && name === binding) {
            found = true;
        }
        if (++i < end && tokens[i] !== ",") {
            return false;
        }
    }
    return found;
}

export function consumer(text, local, module, key, path = "platform:" + module) {
    const tokens = read(text);
    const [name, method, ...extra] = local.split(".");
    if (!name || extra.length || method === "") {
        return false;
    }
    const binding = imports(tokens, method !== undefined && method !== "constructor").get(name);
    if (binding?.module !== path) {
        return false;
    }
    if (method === "constructor") {
        return (
            binding.source + ".constructor" === key &&
            calls(tokens, new Set([name])).has(name) &&
            tokens.some((token, i) => token === "new" && tokens[i + 1] === name && tokens[i + 2] === "(")
        );
    }
    if (method) {
        return binding.source + "." + method === key && methodUse(tokens, name, method);
    }
    return binding.source === key && calls(tokens, new Set([name])).has(name);
}

export function provided(text, binding, module, key) {
    const tokens = read(text);
    const call = calls(tokens, new Set([binding]));
    if (!call.has(binding)) {
        return false;
    }
    return tokens.some((token, i) => {
        if (token !== binding || tokens[i + 1] !== "(" || tokens[i - 1] === "function") {
            return false;
        }
        const params = tokens.slice(i + 2, endOf(tokens, i + 1));
        const references = params.filter(t => /^["']/.test(t)).map(t => t.slice(1, -1));
        return references.includes("platform:" + module) && references.includes(key);
    });
}

function methods(tokens, index) {
    const body = tokens.indexOf("{", index + 2);
    if (body < 0) {
        return [];
    }
    const end = endOf(tokens, body);
    const result = [];
    for (let i = body + 1; i < end; i++) {
        if (tokens[i] === "{") {
            i = endOf(tokens, i);
        } else if (tokens[i] === "(") {
            if (/^[$_a-zA-Z]/.test(tokens[i - 1]) && !["private", "static"].includes(tokens[i - 2])) {
                result.push("." + tokens[i - 1]);
            }
            i = endOf(tokens, i);
        }
    }
    return result;
}

// A forwarded name is evidence only at the end of a path to a declaration.
// Keep one identity for an overload group and for all aliases of a class.
export function supplierBindings(id, text, allowCommon = false) {
    const tokens = read(text);
    if (
        !allowCommon &&
        tokens.some(
            (token, i) => ["from", "import"].includes(token) && /^["'](common:|@tsonic\/common)/.test(tokens[i + 1]),
        )
    ) {
        throw new Error(id + " cannot depend on common");
    }
    const locals = imports(tokens);
    const named = new Map();
    const stars = [];
    function expose(name, binding) {
        const prior = named.get(name);
        if (prior && binding && (prior.source !== binding.source || prior.module !== binding.module)) {
            throw new Error(id + " ambiguous export " + name);
        }
        if (!prior) {
            named.set(name, binding);
        }
    }
    for (let i = 0; i < tokens.length; i++) {
        if (tokens[i] === "{" || tokens[i] === "(") {
            i = endOf(tokens, i);
            continue;
        }
        const exported = tokens[i] === "export";
        if (exported) {
            i++;
        }
        if (exported && tokens[i] === "*" && tokens[i + 1] === "from") {
            stars.push(tokens[i + 2].slice(1, -1));
            continue;
        }
        if (exported && (tokens[i] === "{" || (tokens[i] === "type" && tokens[i + 1] === "{"))) {
            const typeList = tokens[i] === "type";
            if (typeList) {
                i++;
            }
            const end = endOf(tokens, i);
            const module = tokens[end + 1] === "from" ? tokens[end + 2].slice(1, -1) : null;
            for (let j = i + 1; j < end; j++) {
                const typeOnly = tokens[j] === "type";
                if (typeOnly) {
                    j++;
                }
                const source = tokens[j];
                const name = tokens[j + 1] === "as" ? tokens[(j += 2)] : source;
                expose(name, typeList || typeOnly ? null : { module, source });
                if (++j < end && tokens[j] !== ",") {
                    throw new Error(id + " invalid export list");
                }
            }
            i = end;
            continue;
        }
        while (["declare", "async", "abstract"].includes(tokens[i])) {
            i++;
        }
        const kind = tokens[i];
        const name = tokens[i + (kind === "function" && tokens[i + 1] === "*" ? 2 : 1)];
        if (kind === "function" || kind === "class") {
            if (!locals.has(name)) {
                locals.set(name, { operations: kind === "function" ? [""] : methods(tokens, i) });
            }
            if (exported) {
                expose(name, { module: null, source: name });
            }
        } else if (exported && ["type", "interface", "const", "let", "enum"].includes(kind)) {
            expose(name, null);
        }
    }
    for (const [name, binding] of named) {
        if (binding?.module === null) {
            named.set(name, locals.get(binding.source) ?? null);
        }
    }
    return { named, stars };
}
