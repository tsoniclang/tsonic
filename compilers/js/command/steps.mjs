import { kindsOf } from "./support.mjs";

// The facts of the reader are named like the functions of the frontend.
const facts = {
    stateFact: "fact",
    stateRequires: "requires",
    stateThread: "thread",
    stateCalls: "calls",
    stateText: "allow",
    stateNumber: "allow",
    stateTruth: "allow",
};

function* omission({ id, owner, name, inputs, reason }) {
    if (inputs === null) {
        yield ["omit", id, owner, name, reason];
        return;
    }
    yield ["call", id, owner, name, reason];
    for (const rows of inputs) {
        yield ["input"];
        for (const row of rows) {
            yield ["alternative", row.text];
            for (const kind of row.kinds ?? kindsOf(row)) {
                yield ["kind", kind];
            }
            for (const value of row.values ?? []) {
                yield ["value", value];
            }
        }
    }
    yield ["end"];
}

// The answer of the reader. `found` has what it knows about the package of each name.
export function* answerSteps(modules, found) {
    for (const row of modules) {
        yield ["module", row.instance, row.module, row.native, row.content];
        for (const binding of row.bindings ?? []) {
            const { id, owner, name, form, arity } = binding;
            yield ["binding", id, owner, name, form, arity];
        }
        for (const item of row.items) {
            yield [item.members === undefined ? "item" : "type", item.id, item.name, item.native, item.text];
            for (const member of item.members ?? []) {
                yield ["member", member.id, member.native, member.text];
            }
        }
        for (const { name, id } of row.refers) {
            yield ["refer", name, id];
        }
        for (const { name, id } of row.passes) {
            yield ["pass", name, id];
        }
        for (const item of row.omitted) {
            yield* omission(item);
        }
        for (const [name, ...inputs] of row.facts) {
            yield [facts[name], ...inputs];
        }
    }
    for (const [position, library] of found.entries()) {
        if (!library.found) {
            yield ["missing", position, library.reason];
            continue;
        }
        const { instance, module } = modules.find(row => row.libraries.includes(library));
        yield ["found", position, instance, module];
    }
}

// The parts of a conversion of the reader, and its name for the backend.
function partsOf({ kind, empty, of, inputs, rest, result }) {
    if (kind === "nullable") {
        return [empty === "undefined" ? "undefined" : "null", [of]];
    }
    if (kind === "union") {
        return [kind, of.map(row => row.form)];
    }
    if (kind === "function") {
        return [rest ? "rest" : kind, [...inputs, result]];
    }
    return [kind, ["list", "spread", "task", "promise"].includes(kind) ? [of] : []];
}

function* conversion(value) {
    const [kind, parts] = partsOf(value);
    yield ["value", kind, parts.length];
    for (const part of parts) {
        yield* conversion(part);
    }
}

// How the backend calls the kinds of the reader that need no form of their own. A member has no access: it is reached by its object.
const forms = { method: "function", static: "function" };

function* call({ id, kind, access, name, inputs, result, form }, path) {
    if (kind === "native") {
        if (form === "method") {
            yield ["function", id, "native", "", "object", name];
        } else {
            yield [
                "function",
                id,
                form === "constructor" ? "native new" : "native",
                path(access.source),
                "named",
                access.name,
            ];
            if (form === "static") {
                yield ["static", name];
            }
        }
        return;
    }
    const { module, how, name: exported } = access ?? { module: "", how: "object", name };
    yield ["function", id, forms[kind] ?? kind, access?.source ? path(access.source) : module, how, exported];
    if (kind === "static") {
        yield ["static", name];
    }
    // The output makes plain data itself.
    if (kind !== "make") {
        for (const value of [...inputs, result]) {
            yield* conversion(value);
        }
    }
}

function* object({ id, fields }) {
    yield ["object", id];
    for (const row of fields) {
        if (row.fixed !== undefined) {
            yield ["fixed", row.name, row.fixed];
        } else {
            yield ["field", row.name, row.optional];
            yield* conversion(row.convert);
        }
    }
}

// The links for the functions that a program can reach. `loads` says whether the output can load the module of an import,
// and `contentOf` gives the state of a library now.
export function* linkSteps(sites, modules, { loads, path, contentOf }) {
    // A bound function carries its authored source location and its provider's id.
    const homes = new Map(modules.map(row => [JSON.stringify([row.instance, row.module]), row])),
        providers = new Map(),
        states = new Map();
    for (const home of modules) {
        for (const link of home.links) {
            providers.set(link.id, home);
        }
    }
    const current = ({ instance, content, origin }) => {
        if (!states.has(instance)) {
            try {
                states.set(instance, origin === null || contentOf(origin) === content);
            } catch (error) {
                if (!error.code) {
                    throw error;
                }
                states.set(instance, false);
            }
        }
        return states.get(instance);
    };
    for (const { id, instance, module, name } of sites) {
        const home = providers.get(id) ?? homes.get(JSON.stringify([instance, module]));
        if (home === undefined) {
            continue;
        }
        if (!current(home)) {
            yield ["refuse", name + " of " + instance + " is described from another state of the library.", id];
            return;
        }
        // The backend compares the number of links with the functions.
        for (const link of home.links.filter(row => row.id === id)) {
            if (link.access === undefined || link.access === null || loads(link.access)) {
                yield* call(link, path);
            } else {
                yield [
                    "refuse",
                    name +
                        " of " +
                        instance +
                        " is in a copy of " +
                        link.access.module +
                        " that the output cannot load.",
                    id,
                ];
                return;
            }
        }
    }
    for (const row of modules) {
        for (const link of row.links) {
            if (link.kind === "data") {
                yield* object(link);
            }
        }
    }
}
