// Compare checked types with the forms already chosen by the ordinary reader.
// A slot is a position, a class is the reader's item id. Neither uses a displayed type name.
import { findAll } from "./find.mjs";
import { describe } from "./describe.mjs";

function alternatives(parts) {
    return ["union", parts.flatMap(part => part?.[0] === "union" ? part[1] : [part])];
}

function term(form, open) {
    if (form.nullable) return alternatives([term(form.nullable, open), "null"]);
    if (form.alternatives) return alternatives(form.alternatives.map(item => term(item, open)));
    if (form.identity) return ["class", form.identity, []];
    if (form.kind === "type") return ["slot", open.indexOf(form.text)];
    if (form.kind === "promise") return ["task", term(form.element, open)];
    if (form.kind === "bytes" || form.kind === "list") {
        return [form.text.startsWith("Slice<") ? "slice" : "list", form.kind === "bytes" ? "uint8" : term(form.element, open)];
    }
    if (form.callback) return signature(form.callback, open);
    return form.text;
}

function signature({ inputs, result, texts, origin }, open) {
    const modes = inputs.map((item, i) => [(texts?.[i] ?? item.text).startsWith("owned<") ? "owned" : "read", term(item, open)]);
    // A callback supplied by the program can return a loan from any of its inputs.
    const sources = origin === undefined ? inputs.map((_, i) => i) : origin === null ? [] : [inputs.indexOf(origin)];
    return ["call", modes, term(result, open), sources];
}

function project({ inputs, result, open }, texts, origin) {
    return [open.length, signature({ inputs, result, texts, origin }, open), inputs.map(item => item.values ?? null)];
}

function holds(type) {
    if (!Array.isArray(type)) return false;
    if (type[0] === "union") return type[1].some(holds);
    return type[0] === "slot" || type[0] === "call" || type[0] === "list" && holds(type[1]);
}

function complete(type) {
    return Array.isArray(type) ? type.every(complete) : type !== null;
}

function matches([arity, wanted, allowed], [count, pattern, limits]) {
    if (arity && arity !== count) return false;
    const slots = new Map();
    function same(type, form) {
        if (type === null || form === null) return false;
        if (form[0] === "slot") {
            const index = form[1];
            if (index < 0 || index >= count) return false;
            if (arity) return type[0] === "slot" && type[1] === index;
            const key = JSON.stringify(type);
            if (!slots.has(index)) slots.set(index, key);
            return slots.get(index) === key;
        }
        if (typeof form === "string") return type === form;
        if (type[0] !== form[0]) return false;
        switch (form[0]) {
            case "call": {
                const [, args, result, origins] = type;
                if (args.length !== form[1].length || !form[1].every(([mode, part], i) =>
                    mode === args[i][0] && same(args[i][1], part)) || !same(result, form[2])) return false;
                const sources = holds(result) ? form[3].filter(i => args[i][0] === "read" || holds(args[i][1])) : [];
                return origins.length === sources.length && sources.every(i =>
                    origins.some(([slot, carried]) => slot === i && carried === (args[i][0] === "owned")));
            }
            case "class": return type[1] === form[1] && type[2].length === 0;
            case "union": {
                // The reader excludes unions with competing open arms.
                const left = [...type[1]];
                for (const part of form[1].toSorted((a, b) => Number(a[0] === "slot") - Number(b[0] === "slot"))) {
                    const at = left.findIndex(one => same(one, part));
                    if (at === -1) return false;
                    left.splice(at, 1);
                }
                return left.length === 0;
            }
            default: return same(type[1], form[1]);
        }
    }
    return complete(wanted) && same(wanted, pattern) && (arity || slots.size === count)
        && limits.every((values, i) => values === null || allowed[i]?.every(value => values.includes(value)));
}

export function resolveRequests(requests, members, ordinary, support) {
    const found = findAll(requests);
    const uses = ordinary.flatMap(home => home.libraries.map(library => ({ library, names: home.items.map(item => item.native) })));
    for (const [i, library] of found.entries()) if (library.found) uses.push({ library, names: [requests[i].name] });
    const data = uses.length ? support(describe(requests[0].root, uses, members, project)) : [];
    const bindings = new Map();
    for (const [i, row] of requests.entries()) {
        const library = found[i];
        const refuse = reason => ({ refusal: ["moduleRefusal", i, row.specifier + "." + row.name + " " + reason] });
        if (!library.found) return refuse(library.reason);
        const home = data.find(item => item.libraries.includes(library));
        if (!home) return refuse("has no platform declaration.");
        const choices = home.links.filter(link => link.kind === "function" &&
            home.items.some(item => item.id === link.id && item.native === row.name) && matches(row.signature, link.projection));
        if (!choices.length) return refuse("has no callable with this signature and access.");
        if (choices.length > 1) return refuse("has more than one matching callable.");
        bindings.set(row.id, { home, link: { ...choices[0], id: row.id } });
    }
    return { bindings, data };
}
