import ts from "typescript";
import { find } from "./find.mjs";
import { Forms, inside, memberName, nothing, nullable, one, reject, Unsupported } from "./forms.mjs";
import { digest, Homes, mark, marks, unmark } from "./homes.mjs";
import { freeName } from "./inputs.mjs";
import { given } from "./origins.mjs";
import { open, plainSymbol } from "./program.mjs";

export function describe(folder, uses, members, inputs) {
    const program = open(
        uses.map(row => row.library),
        inputs,
    );
    const answer = new Description(program, folder, new Set(members));
    for (const { library, names } of uses) {
        answer.library(library, names);
    }
    return answer.finish();
}

const flags = ts.ModifierFlags;
const hidden = node => ts.getCombinedModifierFlags(node) & (flags.Private | flags.Protected);
const annotated = (node, flag) => Boolean(ts.getCombinedModifierFlags(node) & flag);

// What every operation has to state, and what every input states that is lent and is not one of the basic types.
const operation = (id, thread) => [
    ["stateRequires", id, "whole", 0, "nothing", null],
    ["stateThread", id, thread, 0],
];
const lent = (id, index, item) =>
    /^\(?(?:owned<|(?:string|float64|boolean|null| \| )+\)?$)/.test(item.text)
        ? []
        : [["stateFact", id, "input", index, "escapes", "no"]];

// A library can call a function at any time and any number of times, on the thread of the program, and its errors can be handled.
const callable = (id, subject, position) => [
    ...["during", "later", "repeated", "overlapping"].map(how => ["stateCalls", id, subject, position, how]),
    ["stateFact", id, subject, position, "accepts", "native"],
];

const unloaded = "the package has only types, and no file that Node can load";

class Description {
    #modules = new Map();
    #constructors = new Map();
    // The ids of what is left out.
    #left = new Set();
    #queue = [];
    #listed = new Set();

    constructor(program, folder, spelled) {
        this.program = program;
        this.checker = program.checker;
        this.spelled = spelled;
        this.homes = new Homes(program.program, folder, program.libraries);
        this.forms = new Forms(program.checker, this.homes);
    }

    #module(home) {
        let row = this.#modules.get(home.key);
        if (row === undefined) {
            row = {
                home,
                libraries: [],
                asked: new Map(),
                absent: [],
                items: [],
                passes: [],
                facts: [],
                omitted: [],
                links: [],
            };
            this.#modules.set(home.key, row);
        }
        return row;
    }

    // Only the types that a kept declaration names are described.
    #need(text) {
        for (const key of marks(text)) {
            if (this.#listed.has(key)) {
                continue;
            }
            this.#listed.add(key);
            const type = this.homes.byKey.get(key);
            this.#queue.push(type);
        }
    }

    library(library, names) {
        const exported = this.program.exportsOf(library),
            row = this.#module(this.homes.ofLibrary(library));
        row.libraries.push(library);
        // Several packages of a program can ask for the same module.
        for (const name of names) {
            const files = row.asked.get(name);
            if (files !== undefined) {
                files.add(library.runtime);
                continue;
            }
            row.asked.set(name, new Set([library.runtime]));
            if (exported === null) {
                this.#omit(row, null, name, "a module without valid declarations");
            } else {
                this.#attempt(row, null, name, () => this.#export(row, library, exported, name));
            }
        }
    }

    #attempt(row, owner, name, read) {
        try {
            read();
        } catch (error) {
            if (!(error instanceof Unsupported)) {
                throw error;
            }
            this.#omit(row, owner, name, error.message);
        }
    }

    #export(row, library, exported, name) {
        const found = exported.get(name);
        if (!found) {
            if (exported.has("export=")) {
                reject("an export assignment");
            }
            if (exported.has("default") && exported.size === 1) {
                reject("a default export instead of a named export");
            }
            row.absent.push(name);
            return;
        }
        const node = one(found.symbol),
            at = { home: row.home, name };
        const access =
            library.format === null
                ? null
                : {
                      module: library.native,
                      source: library.source,
                      types: library.types,
                      files: row.asked.get(name),
                      ...found.access,
                  };
        if (ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
            const form = this.forms.object(node, at, true);
            const own = this.homes.byKey.get(marks(form.text)[0]);
            this.#need(form.text);
            if (own.home !== row.home || own.name !== name) {
                row.passes.push({ name, id: own.key });
            }
            if (ts.isClassDeclaration(node)) {
                this.#constructors.set(own.key, access);
            }
            return;
        }
        if (!access) {
            reject(unloaded);
        }
        const own = freeName(name, other => exported.has(other)),
            start = row.items.length;
        if (ts.isFunctionDeclaration(node)) {
            this.#calls(row, null, own, node, { kind: "function", access, at });
        } else if (ts.isVariableDeclaration(node)) {
            this.#value(row, null, own, node, { access, at });
        } else {
            reject("unsupported " + ts.SyntaxKind[node.kind]);
        }
        if (own !== name) {
            for (const item of row.items.slice(start)) {
                item.native = name;
            }
            row.passes.push({ name, id: row.items[start].id });
        }
    }

    #calls(row, owner, name, node, site) {
        if (node.questionToken) {
            reject("optional method");
        }
        const params = this.forms.parameters(node, site.at, true);
        const result = site.kind === "new" ? nothing : this.forms.read(node.type, inside(site.at, "result"), false);
        const inputs = [];
        for (const item of params) {
            if (item.optional) {
                this.#operation(row, owner, name, { inputs, result }, site);
            }
            inputs.push(item.rest ? { ...item, convert: { ...item.convert, kind: "spread" } } : item);
        }
        this.#operation(row, owner, name, { inputs, result }, site);
    }

    #omit(row, owner, name, reason) {
        const id = digest(row.home.key, owner?.key ?? null, name, "omitted", reason);
        if (this.#left.has(id)) {
            return;
        }
        this.#left.add(id);
        const label = owner ? owner.name + "." + name : name;
        row.omitted.push({
            id,
            owner: owner?.key ?? null,
            name,
            inputs: null,
            reason: label + " uses " + reason + ". Use a small .js file with simple types.",
        });
    }

    // One callable declaration with its facts and its link.
    #operation(row, owner, name, call, { kind, access }) {
        const { result } = call,
            { texts, text: own, origin, owned } = given(call.inputs, result);
        const self =
            owned && (kind === "method" || kind === "read") && owner !== null
                ? ["this: owned<" + owner.type + ">"]
                : [];
        const text =
            "(" +
            [
                ...self,
                ...call.inputs.map((item, index) => (item.rest ? "..." : "") + item.name + ": " + texts[index]),
            ].join(", ") +
            ")";
        this.#need(text + own);
        const id = digest(
            row.home.key,
            owner?.id ?? null,
            name,
            kind,
            call.inputs.map(item => (item.rest ? "..." : "") + unmark(item.text, key => key)),
        );
        const head =
            kind === "new" && owner !== null
                ? "constructor"
                : (kind === "static" ? "static " : owner === null ? "export declare function " : "") + name;
        this.#add(row, owner, {
            id,
            name,
            native: name,
            open: [],
            result: { text: result.text },
            text: head + text + (kind === "new" && owner !== null ? "" : ": " + own) + ";",
            inputs: call.inputs.map(item => ({
                text: item.held ?? item.text,
                kind: item.kind,
                values: item.values ?? null,
            })),
        });
        const { facts } = row;
        facts.push(...operation(id, "program"));
        if (result.text === "never") {
            facts.push(["stateFact", id, "whole", 0, "ends", "no"]);
        }
        for (const [index, item] of call.inputs.entries()) {
            facts.push(
                ...(item === origin
                    ? [["stateFact", id, "input", index, "escapes", "result"]]
                    : lent(id, index, { text: texts[index] })),
            );
            if (item.calls === true) {
                facts.push(...callable(id, "input", index));
            }
        }
        for (const [place, called] of (result.places ?? []).entries()) {
            if (called) {
                facts.push(...callable(id, "result", place));
            }
        }
        row.links.push({
            id,
            kind,
            access,
            owner: owner?.name ?? null,
            name,
            signature: 0,
            types: call.inputs.map(item => [item.nativeType ?? item.text]),
            inputs: call.inputs.map(item => item.convert),
            result: result.convert,
        });
        return id;
    }

    #add(row, owner, item) {
        if (owner === null) {
            row.items.push(item);
        } else {
            owner.item.members.push(item);
        }
    }

    #value(row, owner, name, node, { access, at }) {
        if (!node.questionToken && node.type && ts.isFunctionTypeNode(node.type)) {
            this.#calls(row, owner, name, node.type, { kind: owner ? "method" : "function", access, at });
            return;
        }
        const read = input => {
            const form = this.forms.read(node.type, inside(at, input ? "value" : "result"), input);
            if (form.kind === "void" || form.kind === "never") {
                reject("field without a value");
            }
            return node.questionToken ? nullable(form, input ? "undefined" : "both") : form;
        };
        const result = read(false);
        this.#operation(row, owner, name, { inputs: [], result }, { kind: "read", access });
        if (!owner || annotated(node, flags.Readonly)) {
            return;
        }
        const value = { name: "value", ...read(true) };
        this.#operation(row, owner, name, { inputs: [value], result: nothing }, { kind: "write", access });
    }

    finish() {
        while (this.#queue.length > 0) {
            const type = this.#queue.shift(),
                row = this.#module(type.home);
            const copy = type.handle === true || type.copy;
            type.item = {
                id: type.key,
                name: type.name,
                native: type.native,
                text: "export declare class " + type.name + (copy ? " implements Copy" : ""),
                members: [],
            };
            row.items.push(type.item);
            if (type.handle === true) {
                this.#handle(row, type);
            } else {
                this.#data(row, type);
            }
        }
        return this.#render();
    }

    #data(row, type) {
        const inputs = [],
            fields = [];
        row.facts.push(["stateFact", type.key, "whole", 0, "category", "value"]);
        const maker = digest(type.key, "constructor");
        for (const field of this.forms.data.get(type)) {
            if (field.optional && !this.spelled.has(field.name)) {
                continue;
            }
            this.#need(field.form.text);
            const id = digest(type.key, field.name);
            type.item.members.push({
                id,
                name: field.name,
                native: field.name,
                text: field.name + ": " + field.form.text + ";",
            });
            if (!field.optional) {
                // The object keeps what it gets, so a value that is not copied has to be given to it.
                const given = {
                    text: field.form.copy ? field.form.text : "owned<" + field.form.text + ">",
                    kind: field.form.kind,
                    values: null,
                };
                row.facts.push(...lent(maker, inputs.length, given));
                inputs.push({
                    name: freeName(
                        field.name,
                        name =>
                            inputs.some(item => item.name === name) ||
                            type.item.members.some(item => item.name === name),
                    ),
                    ...given,
                });
            }
            fields.push({ name: field.name, optional: field.optional, convert: field.convert });
        }
        row.facts.push(...operation(maker, "any"));
        type.item.members.push({
            id: maker,
            name: "constructor",
            native: "constructor",
            open: [],
            result: { text: "void" },
            inputs,
            text: "constructor(" + inputs.map(item => item.name + ": " + item.text).join(", ") + ");",
        });
        row.links.push(
            { id: type.key, kind: "data", name: type.name, fields },
            { id: maker, kind: "make", name: type.name, inputs: inputs.map(() => ({ kind: "same" })) },
        );
    }

    #handle(row, type) {
        const own = { ...type, type: mark(type) };
        row.facts.push(
            ["stateFact", type.key, "whole", 0, "category", "handle"],
            ["stateFact", type.key, "whole", 0, "identity", "yes"],
        );
        const access = this.#constructors.get(type.key);
        const at = { home: type.home, name: type.name, receiver: type };
        const groups = new Map();
        this.#members(type.node, groups, new Set());
        if (access !== undefined && !groups.has("constructor")) {
            groups.set("constructor", [{ parameters: [] }]);
        }
        for (const [key, nodes] of groups) {
            const node = nodes[0],
                make = key === "constructor",
                name = key.replace(/^static /, "");
            const direct = make || key !== name;
            if ((direct && access === undefined) || (!make && !this.spelled.has(name))) {
                continue;
            }
            this.#attempt(row, type, name, () => {
                if (nodes.length > 1) {
                    reject("overloaded signatures");
                }
                if (direct && !access) {
                    reject(unloaded);
                }
                if ((node.kind && hidden(node)) || (make && annotated(type.node, flags.Abstract))) {
                    reject("a non-public constructor or member");
                }
                const site = { at: inside(at, name), access: direct ? access : null };
                if (make || ts.isMethodDeclaration(node) || ts.isMethodSignature(node)) {
                    this.#calls(row, own, name, node, { ...site, kind: make ? "new" : direct ? "static" : "method" });
                } else if (!direct && (ts.isPropertySignature(node) || ts.isPropertyDeclaration(node))) {
                    this.#value(row, own, name, node, site);
                } else {
                    reject("unsupported class member");
                }
            });
        }
    }

    #members(node, groups, visited) {
        if (visited.has(node)) {
            return;
        }
        visited.add(node);
        const own = new Map();
        for (const item of node.members) {
            if (item.name && ts.isPrivateIdentifier(item.name)) {
                continue;
            }
            const name = (annotated(item, flags.Static) ? "static " : "") + memberName(item);
            if (!own.has(name)) {
                own.set(name, []);
            }
            own.get(name).push(item);
        }
        for (const [key, items] of own) {
            if (!groups.has(key)) {
                groups.set(key, items);
            }
        }
        for (const clause of node.heritageClauses ?? []) {
            if (clause.token !== ts.SyntaxKind.ExtendsKeyword) {
                continue;
            }
            for (const base of clause.types) {
                const symbol = plainSymbol(this.checker, this.checker.getSymbolAtLocation(base.expression));
                const declaration = symbol?.declarations?.[0];
                if (declaration?.members) {
                    this.#members(declaration, groups, visited);
                }
            }
        }
    }

    // Writes the names of the types in each module. A name that the module has already gets a number.
    #render() {
        const known = this.homes.byKey,
            modules = [];
        for (const row of this.#modules.values()) {
            const taken = new Set([...row.items, ...row.passes].map(item => item.name)),
                refers = new Map();
            const own = row.items.flatMap(item => [item, ...(item.members ?? [])]);
            const texts = [
                ...own.flatMap(item => [
                    item,
                    ...(item.inputs ?? []),
                    ...(item.result === undefined ? [] : [item.result]),
                ]),
                ...row.omitted.flatMap(item => (item.inputs ?? []).flat()).filter(item => item.text !== undefined),
            ];
            const foreign = [...new Set(texts.flatMap(item => marks(item.text)))]
                .map(key => known.get(key))
                .filter(type => type.home !== row.home);
            for (const type of foreign.sort((a, b) =>
                a.name < b.name ? -1 : a.name > b.name ? 1 : a.key < b.key ? -1 : 1,
            )) {
                let name = type.name;
                for (let count = 2; taken.has(name); count += 1) {
                    name = type.name + "_" + count;
                }
                taken.add(name);
                refers.set(type.key, name);
            }
            for (const item of texts) {
                item.text = unmark(item.text, key => refers.get(key) ?? known.get(key).name);
            }
            // A program can also import the names of the reader, such as `Name_Object`.
            for (const [id, name] of refers) {
                if (row.absent.includes(name)) {
                    row.passes.push({ name, id });
                }
            }
            const absent = row.absent.filter(name => !taken.has(name));
            const { instance, module, native, content, origin } = row.home;
            modules.push({
                instance,
                module,
                native,
                content,
                origin,
                libraries: row.libraries,
                items: row.items,
                refers: [...refers].map(([id, name]) => ({ name, id })),
                passes: row.passes,
                facts: row.facts,
                omitted: row.omitted,
                absent,
                links: row.links,
            });
        }
        return modules;
    }
}

export { find };
