// The limits of the reader: what the frontend takes from the declaration of a library. The rest is an omission with its reason.
export const support = {
    // Plain data with parts that are not copied, and a list of values for a field.
    data: false,
    // What the text of a declaration can use besides the types of the answer.
    names: [
        "string",
        "float64",
        "boolean",
        "void",
        "never",
        "null",
        "owned",
        "Slice",
        "uint8",
        "uint16",
        "uint32",
        "uint64",
        "int8",
        "int16",
        "int32",
        "int64",
        "float16",
        "float32",
        "[]",
        "Error",
        "Task",
        "Unknown",
    ],
};

export const allKinds = ["text", "number", "truth", "list", "function", "object"];

const kinds = {
    text: "text",
    number: "number",
    truth: "truth",
    bytes: "list",
    list: "list",
    function: "function",
    error: "object",
    promise: "object",
    object: "object",
};

// What an input with this type can be, as kinds.
export const kindsOf = ({ text, kind }) => [
    ...(Object.hasOwn(kinds, kind) ? [kinds[kind]] : allKinds),
    ...(/ \| null>?$/.test(text) ? ["null"] : []),
];

// A type without the inputs that a result names as its origins: `T` for `origins<T, a | b>`.
function withoutOrigins(text) {
    let left = text.replaceAll("=>", "=");
    for (let at = left.lastIndexOf("origins<"); at !== -1; at = left.lastIndexOf("origins<")) {
        const first = at + "origins<".length;
        let depth = 1,
            comma = first,
            end = first;
        for (; depth > 0; end += 1) {
            if ("<([".includes(left[end])) {
                depth += 1;
            } else if (">)]".includes(left[end])) {
                depth -= 1;
            } else if (left[end] === "," && depth === 1) {
                comma = end;
            }
        }
        left = left.slice(0, at) + left.slice(first, comma) + left.slice(end);
    }
    return left;
}
// The names in a type, without those of the inputs of a function. `[]` is a list that grows.
const namesIn = text =>
    withoutOrigins(text)
        .replace(/[\w$]+\??: /g, "")
        .match(/[A-Za-z_$][\w$]*|\[\]/g) ?? [];
// The facts that list the values of an input.
export const stated = { string: "stateText", number: "stateNumber", boolean: "stateTruth" };
const without = (needs, id, owner, name, inputs) => ({
    id,
    owner,
    name,
    inputs,
    reason: "not supported yet: " + needs.join(", "),
});

// What a declaration needs that the compiler does not have. `known` are the names that it can use.
function needsOf(item, known) {
    const { inputs, open = [] } = item;
    const texts =
        inputs === undefined
            ? [item.text.slice(item.text.indexOf(": ") + 2)]
            : [...inputs.map(input => input.text), item.result.text];
    return missing(texts, open, known);
}
const missing = (texts, open, known) =>
    [...new Set(texts.flatMap(namesIn))].filter(name => !known.has(name) && !open.includes(name));
const knownIn = (row, kept, names) =>
    new Set([...names, ...[...row.refers, ...row.items].filter(item => kept.has(item.id)).map(item => item.name)]);

// A copy of plain data is made field by field, and the compiler has no copy of a value of any type.
const anyField = "a field with a value of any type",
    anything = text => namesIn(text).includes("Unknown");

// What a class needs. No object of plain data can be made without its required fields, which are the inputs of its constructor.
function classNeeds(row, item, known, given) {
    if (!row.links.some(link => link.id === item.id && link.kind === "data")) {
        return [];
    }
    if (!given.data && !item.text.endsWith(" implements Copy")) {
        return ["plain data that is not copied"];
    }
    const maker = item.members.find(member => member.name === "constructor");
    if (!given.data && maker.inputs.some(input => anything(input.text))) {
        return [anyField];
    }
    return needsOf(maker, known);
}

// The ids of the classes that can be declared, and for the others what they need. One can need another one.
function classesOf(modules, given) {
    const classes = modules.flatMap(row =>
        row.items.filter(item => item.members !== undefined).map(item => ({ row, item })),
    );
    const kept = new Set(classes.map(({ item }) => item.id)),
        needed = new Map();
    for (let count = -1; count !== kept.size;) {
        count = kept.size;
        for (const { row, item } of classes.filter(({ item }) => kept.has(item.id))) {
            const needs = classNeeds(row, item, knownIn(row, kept, given.names), given);
            if (needs.length === 0) {
                continue;
            }
            kept.delete(item.id);
            needed.set(item.id, needs);
        }
    }
    return { kept, needed };
}

// An omission with an input that no value of the program can be says only that the name is there. The other lists lose the
// rows without a kind, because the frontend takes such a row for one of which nothing is known.
function met(item, items) {
    if (item.inputs === null) {
        return [item];
    }
    const inputs = item.inputs.map(list => list.filter(one => one.text !== undefined || one.kinds.length > 0));
    if (inputs.every(list => list.length > 0)) {
        return [{ ...item, inputs }];
    }
    const around = item.owner === null ? items : items.find(one => one.id === item.owner).members;
    return around.some(one => one.name === item.name) ? [] : [{ ...item, inputs: null }];
}

// One module of the answer. `kept` has the ids of the classes that are declared, and `ids` gets everything that is.
function reduced(row, given, { kept, needed }, ids) {
    const refers = row.refers.filter(item => kept.has(item.id)),
        known = knownIn(row, kept, given.names),
        omitted = [];
    const listed = new Set(row.facts.filter(([name]) => Object.values(stated).includes(name)).map(fact => fact[1]));
    const optional = new Set(
        row.links
            .filter(link => link.kind === "data")
            .flatMap(link => link.fields.filter(field => field.optional).map(field => link.id + "." + field.name)),
    );
    // Whether a function or a field can be declared. If not, it is omitted.
    const takes = (item, owner) => {
        const { id, name, inputs } = item,
            needs = needsOf(item, known);
        if (!given.data && inputs === undefined && listed.has(id) && optional.has(owner + "." + name)) {
            needs.push("a list of values for a field");
        }
        if (!given.data && inputs === undefined && owner !== null && anything(item.text)) {
            needs.push(anyField);
        }
        if (needs.length === 0) {
            ids.add(id);
        } else {
            omitted.push(without(needs, id, owner, name, inputs?.map(input => [input]) ?? null));
        }
        return needs.length === 0;
    };
    // The constructor has the list of values, and nothing changes the field later.
    const closed = member =>
        !given.data && member.inputs === undefined && listed.has(member.id)
            ? { ...member, text: "readonly " + member.text }
            : member;
    const items = [];
    for (const item of row.items) {
        if (item.members === undefined) {
            if (takes(item, null)) {
                items.push(item);
            }
        } else if (kept.has(item.id)) {
            ids.add(item.id);
            items.push({ ...item, members: item.members.filter(member => takes(member, item.id)).map(closed) });
        } else {
            omitted.push(without(needed.get(item.id), item.id, null, item.name, null));
        }
    }
    // A class that is left out covers what was left out of it. The compiler shows the last reason of a name.
    omitted.unshift(...row.omitted.filter(item => item.owner === null || kept.has(item.owner)));
    // What cannot be written in the type of an input is given by its kinds.
    const written = one =>
        one.text === undefined || missing([one.text], [], known).length === 0
            ? one
            : { kinds: kindsOf(one), native: one.text };
    const left = omitted
        .map(item => ({ ...item, inputs: item.inputs?.map(list => list.map(written)) ?? null }))
        .flatMap(item => met(item, items));
    const used = new Set(
        [
            ...items.flatMap(item => [item, ...(item.members ?? [])]).map(item => item.text),
            ...left.flatMap(item => (item.inputs ?? []).flat()).map(item => item.text ?? ""),
        ].flatMap(namesIn),
    );
    const fields = new Set(
        items.flatMap(item =>
            (item.members ?? []).filter(member => ids.has(member.id)).map(member => item.id + "." + member.name),
        ),
    );
    return {
        ...row,
        items,
        omitted: left,
        refers: refers.filter(item => used.has(item.name)),
        facts: row.facts.filter(
            fact =>
                given.data ||
                !listed.has(fact[1]) ||
                !items.some(item => item.members?.some(member => member.id === fact[1] && member.inputs === undefined)),
        ),
        links: row.links.map(link =>
            link.kind === "data"
                ? {
                      ...link,
                      fields: link.fields.filter(
                          field => field.fixed !== undefined || fields.has(link.id + "." + field.name),
                      ),
                  }
                : link,
        ),
    };
}

// A class can be declared in another module. A function with a reserved name is here,
// and a later overload can still provide it when its first declaration is left out.
function aliases(row, ids, needed) {
    const passes = [],
        omitted = [...row.omitted];
    for (const item of row.passes) {
        if (ids.has(item.id)) {
            passes.push(item);
            continue;
        }
        const { name } = item,
            id = JSON.stringify([item.id, row.instance, row.module, name]);
        if (needed.has(item.id)) {
            omitted.push(without(needed.get(item.id), id, null, name, null));
            continue;
        }
        const other = row.items.find(one => one.native === name);
        if (other !== undefined) {
            passes.push({ name, id: other.id });
        } else {
            omitted.push({ ...row.omitted.find(one => one.id === item.id), id, name });
        }
    }
    return { passes, omitted };
}

// An answer of the reader, in which everything that the compiler cannot take is an omission with its reason.
export function supported(modules, given) {
    const ids = new Set(),
        classes = classesOf(modules, given);
    const rows = modules.map(row => reduced(row, given, classes, ids));
    return rows.map(row => ({
        ...row,
        ...aliases(row, ids, classes.needed),
        facts: row.facts.filter(fact => ids.has(fact[1])),
        links: row.links.filter(link => ids.has(link.id)),
    }));
}
