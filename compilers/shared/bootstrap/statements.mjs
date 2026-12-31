// The facts of one declaration in a short form, and the calls of the interface for them. The functions of the platform, the
// cases and the projects of the tests use this form. The seed compiler has its own form, which `namedOf` reads.

const word = value => (typeof value === "boolean" ? (value ? "yes" : "no") : value);
const condition = value => (typeof value === "string" ? [value, null] : ["text", value.text]);

const wholeFacts = [
    "fails",
    "failslater",
    "failsclose",
    "ends",
    "reenters",
    "executor",
    "device",
    "encoded",
    "deviceRole",
    "devicePlace",
    "deviceFeature",
    "runtime",
    "callsThroughResult",
    "fixed",
    "category",
    "identity",
    "equality",
    "release",
    "sendable",
    "shareable",
];

function* statementsOf(id, { inputs = [], result = [], types = [], receiver, ...whole }) {
    if (whole.foreign !== undefined) {
        const { symbol, archive, ...other } = whole.foreign;
        yield ["stateFact", id, "whole", 0, "foreignSymbol", symbol ?? ""];
        yield ["stateFact", id, "whole", 0, "foreignArchive", archive ?? ""];
        for (const key of Object.keys(other)) {
            yield ["stateFact", id, "whole", 0, "foreign." + key, ""];
        }
    }
    for (const site of whole.markerSite ?? []) {
        yield ["stateFact", id, "whole", 0, "markerSite", site];
    }
    for (const field of whole.markerNamed ?? []) {
        yield ["stateFact", id, "whole", 0, "markerNamed", field];
    }
    if (whole.markerRepeatable !== undefined) {
        yield ["stateFact", id, "whole", 0, "markerRepeatable", word(whole.markerRepeatable)];
    }
    for (const name of wholeFacts) {
        if (whole[name] !== undefined) {
            yield ["stateFact", id, "whole", 0, name, word(whole[name])];
        }
    }
    for (const [i, type] of types.entries()) {
        for (const key of ["takes", "storage"]) {
            if (type[key] !== undefined) {
                yield ["stateFact", id, "type", i, key, type[key]];
            }
        }
    }
    if (whole.requires !== undefined) {
        yield ["stateRequires", id, "whole", 0, ...condition(whole.requires)];
    }
    if (whole.thread !== undefined) {
        yield [
            "stateThread",
            id,
            ...(typeof whole.thread === "string" ? [whole.thread, 0] : ["input", whole.thread.input]),
        ];
    }
    for (const [subject, position, input] of [
        ...(receiver === undefined ? [] : [["receiver", 0, receiver]]),
        ...inputs.map((input, i) => ["input", i, input]),
        ...result.map((place, i) => ["result", i, place]),
    ]) {
        for (const name of ["keeps", "escapes", "accepts", "region", "executor"]) {
            if (input[name] !== undefined) {
                yield ["stateFact", id, subject, position, name, word(input[name])];
            }
        }
        if (input.byteCount !== undefined) {
            yield ["stateFact", id, subject, position, "byteCount", String(input.byteCount)];
        }
        if (input.writes !== undefined) {
            yield ["stateWrites", id, subject, position, ...input.writes];
        }
        if (input.requires !== undefined) {
            yield ["stateRequires", id, subject, position, ...condition(input.requires)];
        }
        for (const how of input.calls?.length === 0 ? ["never"] : (input.calls ?? [])) {
            yield ["stateCalls", id, subject, position, how];
        }
        yield* valuesOf(id, position, input.values ?? []);
    }
}

function* valuesOf(id, position, values) {
    const names = { string: "stateText", number: "stateNumber", boolean: "stateTruth" };
    for (const value of values) {
        yield [names[typeof value], id, position, value];
    }
}

export function state(api, project, rows) {
    for (const [name, ...values] of rows) {
        if (name === "stateNumber" && typeof values[2] === "number") {
            values[2] = String(values[2]);
        }
        api[name](project, ...values);
    }
}
export function stateFacts(api, project, id, facts) {
    state(api, project, statementsOf(id, facts));
}

// The text that the compiler makes of a library. An item with `members` is the head of a type.
export function textOf(items) {
    return items
        .map(({ text, members }) =>
            members === undefined ? text + "\n" : text + " {\n" + members.map(row => row.text + "\n").join("") + "}\n",
        )
        .join("");
}

// A library as a target describes it.
export function describe(
    api,
    project,
    { instance, module, native, content, items = [], bindings = [], refers = [], passes = [], omitted = [] },
) {
    api.describeModule(project, instance, module, native, content);
    for (const { id, owner = null, name, kind, arity } of bindings) {
        api.declareBinding(project, id, owner, name, kind, arity);
    }
    for (const { id, name, native: known = name, text, members } of items) {
        if (members === undefined) {
            api.declareItem(project, id, name, known, text);
        } else {
            api.declareType(project, id, name, known, text);
        }
        for (const row of members ?? []) {
            api.declareMember(project, row.id, row.native ?? row.id, row.text);
        }
    }
    for (const [name, id] of refers) {
        api.referTo(project, name, id);
    }
    for (const [name, id] of passes) {
        api.passOn(project, name, id);
    }
    for (const { id, owner = null, name, count = null, reason } of omitted) {
        api.omitItem(project, id, owner, name, count, reason);
    }
    for (const { id, inputs = [] } of omitted) {
        for (const { at, type, kinds = [], values = [] } of inputs) {
            if (type !== undefined) {
                api.omittedInput(project, id, at, type);
            }
            for (const kind of kinds) {
                api.omittedKind(project, id, at, kind);
            }
            state(api, project, valuesOf(id, at, values));
        }
    }
    for (const { id, facts = {} } of items.flatMap(item => [item, ...(item.members ?? [])])) {
        stateFacts(api, project, id, facts);
    }
}

// The parts of a list between commas that are in no bracket.
function split(text) {
    const parts = [""];
    let depth = 0;
    for (const [i, char] of [...text].entries()) {
        if ("<([{".includes(char)) {
            depth += 1;
        } else if (")]}".includes(char) || (char === ">" && text[i - 1] !== "=")) {
            depth -= 1;
        }
        if (char === "," && depth === 0) {
            parts.push("");
        } else {
            parts[parts.length - 1] += char;
        }
    }
    return parts.map(part => part.trim()).filter(part => part !== "");
}

function closing(text, open) {
    let depth = 0;
    for (let i = open; i < text.length; i += 1) {
        if (text[i] === "(") {
            depth += 1;
        } else if (text[i] === ")" && (depth -= 1) === 0) {
            return i;
        }
    }
    throw Error("No end of the inputs in " + text);
}

function declarationAt(text, start) {
    const declaration = /^export declare function (\w+)[^;]*;/.exec(text.slice(start));
    if (declaration === null) {
        throw Error("No function without a body at " + start);
    }
    const generic = /^export declare function \w+(<[^(]*>)?\(/.exec(declaration[0]);
    const open = generic[0].length - 1,
        end = closing(declaration[0], open);
    const inputs = split(declaration[0].slice(open + 1, end)).map(input => {
        const [, name, type] = /^(\w+)\s*:\s*([^]*)$/.exec(input);
        return { name, type };
    });
    // A value of an open type can carry a loan, except if it is copied.
    const carriers = split((generic[1] ?? "<>").slice(1, -1))
        .filter(row => !/\bImplicitlyCopyable\b/.test(row))
        .map(row => /^\w+/.exec(row)[0]);
    return {
        name: declaration[1],
        carriers,
        inputs,
        result: declaration[0]
            .slice(end + 1)
            .replace(/^\s*:\s*/, "")
            .slice(0, -1),
    };
}

// The loan of an input is a part of the result if the result names it, or if it names no origin and this is the only input.
function escapes(result, name, alone, carriers) {
    const loan = /\b(?:borrow|mut|origins)<[^]*>/.exec(result);
    if (loan === null) {
        return alone && carriers.some(open => new RegExp("\\b" + open + "\\b").test(result)) ? "result" : "no";
    }
    const [, ...origins] = split(loan[0].slice(loan[0].indexOf("<") + 1, -1));
    return origins.includes(name) || (origins.length === 0 && alone) ? "result" : "no";
}

function inputFacts({ name, type }, row, { mayFail, result, alone, carriers }) {
    const {
        normal = "None",
        failure = "None",
        retained = false,
        callback = "Never",
        condition: required = "None",
        obligation = null,
    } = row;
    const words = { None: "none", Contents: "contents", Replace: "replace" };
    const facts = { escapes: escapes(result, name, alone, carriers) };
    if (type.startsWith("mut<") || normal !== "None" || failure !== "None") {
        facts.writes = [words[normal], words[failure]];
    }
    if (type.startsWith("owned<") || retained) {
        facts.keeps = retained;
    }
    if (type.includes("=>") || callback !== "Never") {
        facts.calls =
            callback === "Never" ? [] : callback === "Retained" ? ["later", "repeated"] : ["during", "repeated"];
        facts.accepts = mayFail && callback === "DuringCall" ? "passes" : "native";
    }
    if (required !== "None") {
        facts.requires = required === "Residual" ? { text: obligation } : "minimum";
    }
    return facts;
}

// What the seed compiler knows by the place of a declaration, as named functions with facts. The ids begin with `prefix`.
function namedOf(prefix, text, operations) {
    const found = operations.map(row => ({ row, ...declarationAt(text, row.start) }));
    return found.map(({ row, name, carriers, inputs, result }) => {
        const several = found.filter(other => other.name === name).length > 1;
        const written = several ? name + "(" + inputs.map(({ type }) => type).join(",") + ")" : name;
        const { mayFail = false, independent = false, reentrant = false, obligation = null, parameters } = row;
        return {
            id: prefix + written,
            name: written,
            facts: {
                fails: mayFail,
                reenters: reentrant,
                thread: independent ? "any" : "program",
                requires: obligation === null ? "nothing" : { text: obligation },
                inputs: inputs.map((input, i) =>
                    inputFacts(input, parameters[i] ?? {}, { mayFail, result, alone: inputs.length === 1, carriers }),
                ),
            },
        };
    });
}

// Convert the catalog's ordered input rows at the declaration that owns them.
// The current compiler receives exactly this text, with no second facts input.
function literal(value, name = null) {
    if ((name === "deviceBody" || name === "comptimeBody") && typeof value === "object" && value?.reference) {
        return value.reference;
    }
    if (Array.isArray(value)) {
        return "[" + value.map(literal).join(", ") + "]";
    }
    if (value === null || typeof value !== "object") {
        return JSON.stringify(value);
    }
    return (
        "{ " +
        Object.entries(value)
            .filter(([, item]) => item !== undefined)
            .map(([key, item]) => key + ": " + literal(item, key))
            .join(", ") +
        " }"
    );
}

function attribute({ facts, parameters, members = [] }) {
    const fields = [];
    for (const member of members) {
        const parts = attribute(member);
        fields.push(member.name + ": " + (parts.length === 1 ? parts[0] : "[" + parts.join(", ") + "]"));
    }
    const args = [];
    if (facts) {
        const { inputs = [], ...whole } = facts;
        for (const key of ["receiver", "result", "types"]) {
            if (whole[key] && !Object.keys(whole[key]).length) {
                delete whole[key];
            }
        }
        for (const [i, input] of inputs.entries()) {
            if (!input || !Object.keys(input).length) {
                continue;
            }
            fields.push(parameters[i].name + ": native(" + literal(input) + ")");
        }
        args.push("native(" + literal(whole) + ")");
    }
    if (fields.length) {
        args.push("{ " + fields.join(", ") + " }");
    }
    return args;
}

export function inlineDeclarations(module) {
    const { source, text, operations } = module;
    let declarations = module.declarations;
    if (operations) {
        const { named } = namesOf(module);
        declarations = operations.map(({ start }, i) => ({
            start,
            facts: named[i].facts,
            parameters: declarationAt(text, start).inputs,
        }));
    }
    let output = text.includes('"lang:attributes"') ? "" : 'import { attr, native } from "lang:attributes";\n';
    let start = 0;
    for (const declaration of declarations) {
        output += text.slice(start, declaration.start) + "attr(" + attribute(declaration).join(", ") + ");\n";
        start = declaration.start;
    }
    return { source, text: output + text.slice(start) };
}

// The same for a module in the files of 0.2.0: the names with facts, and the text for which these were written. An id is the
// source and the name.
export function namesOf({ source, text, operations }) {
    const rows = operations.map(({ start, failure, affinity, reentrant, obligation, parameters }) => ({
        start,
        mayFail: failure === "MayFail",
        independent: affinity === "Independent",
        reentrant,
        obligation,
        parameters: parameters.map(row => ({
            normal: row.normalWrite,
            failure: row.failureWrite,
            retained: row.retained,
            callback: row.callback,
            condition: row.condition,
            obligation: row.obligation,
        })),
    }));
    return { named: namedOf(source + "#", text, rows) };
}
