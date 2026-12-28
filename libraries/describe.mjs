import ts from "typescript";
import { find } from "./find.mjs";
import { Forms, inside } from "./forms.mjs";
import { Generics } from "./generics.mjs";
import { digest, Homes, mark, marks, unmark } from "./homes.mjs";
import { freeName, isName } from "./inputs.mjs";
import { given } from "./origins.mjs";
import { open } from "./program.mjs";
import { calls, missing, required } from "./signatures.mjs";

const S = ts.SymbolFlags;

// A branded primitive can be an intersection too.
function objectIdentity(type) {
    if (type.flags & ts.TypeFlags.Object) return true;
    return type.isIntersection() && type.types.every(objectIdentity);
}

// Describes the exports in `uses`, a list of { library, names }, and the members with a name in `members`.
export function describe(folder, uses, members, project = null) {
    const program = open(uses.map(row => row.library)), spelled = new Set(members);
    // An input accepts an object of the library only if the program can have one. That is known after a first round.
    for (let reached = new Set(); ;) {
        const answer = new Description(program, folder, spelled, reached, project);
        for (const { library, names } of uses) answer.library(library, names);
        const modules = answer.finish();
        const all = reached.union(answer.objects);
        if (all.size === reached.size) return modules;
        reached = all;
    }
}

// The facts for an input that has a list of values.
const stated = { string: "stateText", number: "stateNumber", boolean: "stateTruth" };
const values = (id, index, list) => (list ?? []).map(value => [stated[typeof value], id, index, value]);
// What every operation has to state, and what every input states that is lent and is not one of the basic types.
const operation = (id, thread) => [["stateRequires", id, "whole", 0, "nothing", null], ["stateThread", id, thread, 0]];
const lent = (id, index, item) => /^\(?(?:owned<|(?:string|float64|boolean|null| \| )+\)?$)/.test(item.text) ? [] : [["stateFact", id, "input", index, "escapes", "no"]];

// A library can call a function at any time and any number of times, on the thread of the program, and its errors can be handled.
const callable = (id, subject, position) => [...["during", "later", "repeated", "overlapping"].map(how => ["stateCalls", id, subject, position, how]),
    ["stateFact", id, subject, position, "accepts", "native"]];

const unloaded = "the package has only types, and no file that Node can load";

class Description {
    objects = new Set();
    #modules = new Map();
    #constructors = new Map();
    // The ids of what is left out.
    #left = new Set();
    #queue = [];
    #listed = new Set();

    constructor(program, folder, spelled, reached, project) {
        this.project = project;
        this.program = program;
        this.checker = program.checker;
        this.spelled = spelled;
        this.homes = new Homes(program.program, program.checker, folder);
        this.forms = new Forms(program.checker, program.probes, this.homes, reached, program.lost);
    }

    #module(home) {
        let row = this.#modules.get(home.key);
        if (row === undefined) {
            row = { home, libraries: [], asked: new Map(), absent: [], items: [], passes: [], facts: [], omitted: [], links: [] };
            this.#modules.set(home.key, row);
        }
        return row;
    }

    // Only the types that a kept declaration names are described.
    #need(text) {
        for (const key of marks(text)) {
            if (this.#listed.has(key)) continue;
            this.#listed.add(key);
            const type = this.homes.byKey.get(key);
            if (type.handle === true) this.objects.add(key);
            this.#queue.push(type);
        }
    }

    library(library, names) {
        const exported = this.program.exportsOf(library), row = this.#module(this.homes.ofLibrary(library));
        row.libraries.push(library);
        // Several packages of a program can ask for the same module.
        for (const name of names) {
            const files = row.asked.get(name);
            if (files !== undefined) {
                files.add(library.runtime);
                continue;
            }
            row.asked.set(name, new Set([library.runtime]));
            if (exported === null) this.#omit(row, null, name, null, "the module has no types");
            else this.#export(row, library, exported, name);
        }
    }

    // A function or a value. A reserved word can be exported, but no declaration can have it as its name.
    #operations(row, exported, name, describe) {
        const own = freeName(name, other => exported.has(other)), items = row.items.length, omitted = row.omitted.length;
        describe(own);
        if (own === name) return;
        const made = row.items.slice(items);
        for (const item of made) item.native = name;
        if (made.length > 0) row.passes.push({ name, id: made[0].id });
        else for (const item of row.omitted.slice(omitted)) item.name = name;
    }

    #export(row, library, exported, name) {
        const leave = reason => this.#omit(row, null, name, null, reason);
        const found = exported.get(name);
        if (found === undefined) { row.absent.push(name); return; }
        const { symbol } = found, at = { home: row.home, name, depth: 0, generics: new Generics() };
        if (symbol === undefined) return leave("its default export is called " + found.elsewhere + " here");
        // A package that has only types has nothing to load.
        const access = library.format === null ? null : { module: library.native, types: library.types, files: row.asked.get(name), ...found.access };
        if (symbol.flags & (S.Enum | S.EnumMember)) return leave("an enumeration");
        if (found.value !== undefined) return this.#joined(row, found, access, at, leave);
        if (symbol.flags & (S.Class | S.Interface | S.TypeAlias)) this.#type(row, symbol, { access, at, leave });
        if (symbol.flags & S.Class || (symbol.flags & (S.Value | S.Accessor)) === 0) {
            if ((symbol.flags & (S.Class | S.Interface | S.TypeAlias)) === 0) leave(symbol.flags & S.Namespace ? "a namespace" : "no function, type or value");
            return;
        }
        if (access === null) return leave(unloaded);
        const type = this.checker.getTypeOfSymbol(symbol), made = type.getConstructSignatures(), signatures = type.getCallSignatures();
        if (made.length > 0) {
            if (symbol.flags & (S.Interface | S.TypeAlias)) return;
            const result = made[0].getReturnType().symbol;
            if (result?.name === name && result.flags & (S.Class | S.Interface)) return this.#type(row, result, { access, at, leave }, type);
            return this.#operations(row, exported, name, own => this.#calls(row, null, own, made, { kind: "new", access, at, receiver: null }));
        }
        if (symbol.flags & (S.Interface | S.TypeAlias)) return leave("a value with the name of a type");
        if (signatures.length > 0) return this.#operations(row, exported, name, own => this.#calls(row, null, own, signatures, { kind: "function", access, at, receiver: null }));
        if ((symbol.flags & (S.Variable | S.Property | S.Accessor)) === 0) return leave("a namespace");
        // Only the object that a module exports as a whole can be written to.
        const writable = access.how === "member" && (symbol.flags & S.Property) !== 0;
        this.#operations(row, exported, name, own => this.#value(row, null, own, { symbol, type }, { access, at, writable }));
    }

    // A type and a value that have one name and are declared apart. They are one class if the value makes objects of the type.
    #joined(row, { symbol, value }, access, at, leave) {
        const type = this.checker.getTypeOfSymbol(value.symbol), made = type.getConstructSignatures()[0]?.getReturnType().symbol === this.checker.getDeclaredTypeOfSymbol(symbol).symbol;
        if (!made) leave("a value with the name of a type");
        this.#type(row, symbol, { access: access === null ? null : { ...access, ...value.access }, at, leave }, made ? type : null);
    }

    // A type that a program imports. The module where it is declared describes it.
    #type(row, symbol, options, value = null) {
        const { access, at, leave } = options, name = at.name;
        const type = this.forms.choices.bare(this.checker.getDeclaredTypeOfSymbol(symbol)), alias = (symbol.flags & S.TypeAlias) !== 0;
        if (alias && type.symbol !== undefined && type.symbol !== symbol && type.symbol.flags & (S.Class | S.Interface) && this.checker.getTypeArguments(type).length === 0) {
            return this.#type(row, type.symbol, options, value);
        }
        const text = this.#declared(type, { ...at, generics: new Generics() });
        if (text === null) return leave("a type without a form: " + this.forms.native(type));
        const own = this.homes.byKey.get(marks(text)[0]);
        // The name of a list or of bytes has no class.
        if (own === undefined || !text.replace(/^owned</, "").startsWith(mark(own))) return leave("a type without a class of its own: " + this.forms.native(type));
        this.#need(text);
        if (own.home !== row.home || own.name !== name) row.passes.push({ name, id: own.key });
        if (own.handle !== true) return;
        const whole = value ?? (symbol.flags & S.Value ? this.checker.getTypeOfSymbol(symbol) : null);
        if (whole !== null) this.#constructors.set(own.key, { access, type: whole });
    }

    // The class for a type that is imported by its name.
    #declared(type, at) {
        if ((type.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) === 0 || type.getCallSignatures().length > 0) return null;
        return this.forms.isPlain(type) ? this.forms.give(type, at).forms[0]?.text ?? null : this.forms.handle(type, at).text;
    }

    // All calls of one name. `receiver` is the type of the object with which the output calls it, or null.
    #calls(row, owner, name, signatures, site) {
        const answer = calls(this.forms, signatures, site.at, site.receiver);
        for (const item of answer.omitted) {
            for (const known of item.inputs?.flat() ?? []) if (known.text !== undefined) this.#need(known.text);
            this.#omit(row, owner, name, item.inputs, item.reason);
        }
        for (const call of answer.calls) this.#operation(row, owner, name, call, site);
    }

    // The texts of the inputs still have the keys of types here, so the id does not depend on the names in a module.
    #omit(row, owner, name, inputs, reason) {
        const id = digest(row.home.key, owner?.key ?? null, name, "omitted", inputs, reason);
        // A method and a static method of one name can be left out with the same inputs and the same reason.
        if (this.#left.has(id)) return;
        this.#left.add(id);
        row.omitted.push({ id, owner: owner?.key ?? null, name, inputs, reason });
    }

    // One callable declaration with its facts and its link.
    #operation(row, owner, name, call, { kind, access }) {
        const { result } = call, { texts, text: own, origin, owned } = given(call.inputs, result, call.open);
        const self = owned && (kind === "method" || kind === "read") && owner !== null ? ["this: owned<" + owner.type + ">"] : [];
        const text = "(" + [...self, ...call.inputs.map((item, index) => (item.rest ? "..." : "") + item.name + ": " + texts[index])].join(", ") + ")";
        this.#need(text + own);
        const id = digest(row.home.key, owner?.id ?? null, name, kind, call.signature, call.inputs.map(item => (item.rest ? "..." : "") + unmark(item.text, key => key)));
        const open = call.open.length === 0 ? "" : "<" + call.open.join(", ") + ">";
        const head = kind === "new" && owner !== null ? "constructor" : (kind === "static" ? "static " : owner === null ? "export declare function " : "") + name + open;
        this.#add(row, owner, { id, name, native: name, open: call.open, result: { text: result.text }, text: head + text + (kind === "new" && owner !== null ? "" : ": " + own) + ";",
            inputs: call.inputs.map(item => ({ text: item.held ?? item.text, kind: item.kind, values: item.values ?? null })) });
        const { facts } = row;
        facts.push(...operation(id, "program"));
        if (result.text === "never") facts.push(["stateFact", id, "whole", 0, "ends", "no"]);
        for (const [index, item] of call.inputs.entries()) {
            facts.push(...values(id, index, item.values), ...item === origin ? [["stateFact", id, "input", index, "escapes", "result"]] : lent(id, index, { text: texts[index] }));
            if (item.calls === true) facts.push(...callable(id, "input", index));
        }
        for (const [place, called] of (result.places ?? []).entries()) if (called) facts.push(...callable(id, "result", place));
        const projection = this.project === null || kind !== "function" ? {} : { projection: this.project(call, texts, origin) };
        row.links.push({ ...projection, id, kind, access, owner: owner?.name ?? null, name, signature: call.signature,
            types: call.inputs.map(item => [...item.types.map(type => this.#typeText(type)), ...item.absent === undefined ? [] : [item.absent]]), inputs: call.inputs.map(item => item.convert), result: result.convert });
        return id;
    }

    // The type for messages and tests, complete with its module.
    #typeText(type) {
        return this.checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseFullyQualifiedType | ts.TypeFormatFlags.InTypeAlias);
    }

    #add(row, owner, item) { if (owner === null) row.items.push(item); else owner.item.members.push(item); }

    // A value or a field: a function that reads it, and one for each type that can be written.
    #value(row, owner, name, { symbol, type }, { access, at, writable }) {
        const lacking = (symbol.flags & S.Method) !== 0;
        const read = lacking ? { text: null, reason: "a method that the object can lack" } : this.forms.take(type, inside(at, "result"));
        const call = (inputs, result) => ({ signature: 0, open: [], inputs, result });
        if (read.text === null || read.text === "never") this.#omit(row, owner, name, [], "it is " + (read.reason ?? "never there"));
        else if (read.text !== "void") this.#operation(row, owner, name, call([], read), { kind: "read", access });
        if (!writable || ts.getCombinedModifierFlags(symbol.valueDeclaration ?? symbol.declarations?.[0] ?? {}) & ts.ModifierFlags.Readonly) return;
        if (symbol.flags & S.GetAccessor && !(symbol.flags & S.SetAccessor)) return;
        const { forms, others } = missing(required(this.forms.give(type, inside(at, "value")))), nothing = { text: "void", kind: "void", convert: { kind: "same" } };
        for (const form of forms) this.#operation(row, owner, name, call([{ name: "value", ...form }], nothing), { kind: "write", access });
        if (others.length > 0) this.#omit(row, owner, name, [others], "it can be " + others.map(item => item.native).join(" or "));
    }

    finish() {
        while (this.#queue.length > 0) {
            const type = this.#queue.shift(), row = this.#module(type.home);
            const copy = type.handle === true || type.copy;
            type.item = { id: type.key, name: type.name, native: type.native, text: "export declare class " + type.name + (copy ? " implements ImplicitlyCopyable" : ""), members: [] };
            row.items.push(type.item);
            if (type.handle === true) this.#handle(row, type); else this.#data(row, type);
        }
        return this.#render();
    }

    #data(row, type) {
        const inputs = [], fields = [];
        row.facts.push(["stateFact", type.key, "whole", 0, "category", "value"]);
        const maker = digest(type.key, "constructor");
        for (const field of this.forms.data.get(type)) {
            if (field.fixed !== undefined) { fields.push({ name: field.name, optional: false, fixed: field.fixed, convert: null }); continue; }
            if (field.optional && !this.spelled.has(field.name)) continue;
            if (field.form === null) { this.#omit(row, type, field.name, null, field.reason); continue; }
            this.#need(field.form.text);
            const id = digest(type.key, field.name);
            type.item.members.push({ id, name: field.name, native: field.name, text: field.name + ": " + field.form.text + ";" });
            row.facts.push(...values(id, 0, field.values));
            if (!field.optional) {
                // The object keeps what it gets, so a value that is not copied has to be given to it.
                const given = { text: field.form.copy ? field.form.text : "owned<" + field.form.text + ">", kind: field.form.kind, values: field.values };
                row.facts.push(...values(maker, inputs.length, field.values), ...lent(maker, inputs.length, given));
                inputs.push({ name: freeName(field.name, name => inputs.some(item => item.name === name) || type.item.members.some(item => item.name === name)), ...given });
            }
            fields.push({ name: field.name, optional: field.optional, convert: field.convert });
        }
        row.facts.push(...operation(maker, "any"));
        type.item.members.push({ id: maker, name: "constructor", native: "constructor", open: [], result: { text: "void" }, inputs,
            text: "constructor(" + inputs.map(item => item.name + ": " + item.text).join(", ") + ");" });
        row.links.push({ id: type.key, kind: "data", name: type.name, fields },
            { id: maker, kind: "make", name: type.name, inputs: inputs.map(() => ({ kind: "same" })) });
    }

    #handle(row, type) {
        const { checker } = this, at = { home: type.home, name: type.name, depth: 0, generics: type.generics }, access = null;
        const own = { key: type.key, id: type.id, name: type.name, item: type.item, type: mark(type) };
        row.facts.push(["stateFact", type.key, "whole", 0, "category", "handle"]);
        if (objectIdentity(type.type)) row.facts.push(["stateFact", type.key, "whole", 0, "identity", "yes"]);
        const leave = (name, reason) => this.#omit(row, type, name, null, reason);
        const hidden = item => (ts.getCombinedModifierFlags(item.valueDeclaration ?? item.declarations?.[0] ?? {}) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) !== 0;
        const value = this.#constructors.get(type.key);
        if (value !== undefined) {
            const made = value.type.getConstructSignatures().filter(item => !(item.declaration && ts.getCombinedModifierFlags(item.declaration) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)));
            const abstract = value.type.symbol?.valueDeclaration !== undefined && (ts.getCombinedModifierFlags(value.type.symbol.valueDeclaration) & ts.ModifierFlags.Abstract) !== 0;
            if (value.access === null) leave("constructor", unloaded);
            else if (made.length === 0 || abstract) leave("constructor", "no constructor that a program can call");
            else this.#maker(row, own, type, made, { access: value.access, at });
            for (const item of value.access === null ? [] : checker.getPropertiesOfType(value.type)) {
                if (!this.spelled.has(item.name) || item.flags & S.Prototype || hidden(item)) continue;
                const shape = checker.getTypeOfSymbol(item), signatures = shape.getCallSignatures();
                if (signatures.length > 0) this.#calls(row, own, item.name, signatures, { kind: "static", access: value.access, at: { ...at, name: at.name + "_" + item.name }, receiver: value.type });
                else leave(item.name, "a value of the class");
            }
        }
        for (const item of checker.getPropertiesOfType(type.type)) {
            // The `constructor` of an object is not the constructor of a class.
            if (!this.spelled.has(item.name) || !isName(item.name) || item.name === "constructor" || hidden(item)) continue;
            const shape = checker.getTypeOfSymbol(item), place = { ...at, name: at.name + "_" + item.name };
            const present = checker.getNonNullableType(shape), signatures = present.getCallSignatures();
            if (signatures.length > 0 && present === shape) this.#calls(row, own, item.name, signatures, { kind: "method", access, at: place, receiver: type.type });
            else this.#value(row, own, item.name, { symbol: item, type: shape }, { access, at: place, writable: true });
        }
        const base = this.spelled.has("asBase") ? this.forms.choices.base(type.type) ?? this.forms.promiseIn(type.type) : undefined;
        if (base !== undefined) {
            const made = this.forms.take(base, inside(at, "asBase"));
            if (made.text === null) leave("asBase", made.reason);
            else this.#operation(row, own, "asBase", { signature: 0, open: [], inputs: [], result: made }, { kind: "base", access });
        }
    }

    // The type parameters of a constructor are those of its class. The program makes the choice for the bounds.
    #maker(row, owner, type, signatures, { access, at }) {
        const place = { ...at, name: at.name + "_constructor" };
        const own = (type.type.target ?? type.type).typeParameters, given = type.type.target === undefined || type.type.target === type.type ? null : this.checker.getTypeArguments(type.type);
        const fresh = signatures.some(item => item.typeParameters !== undefined && item.typeParameters.length !== own?.length);
        if (fresh) { this.#omit(row, type, "constructor", null, "a constructor with type parameters of its own"); return; }
        const rows = new Map(type.generics.rows);
        for (const item of signatures) for (const [index, parameter] of (item.typeParameters ?? []).entries()) rows.set(parameter, { type: given === null ? type.generics.rows.get(own[index]).type : given[index], loose: false, exact: true });
        this.#calls(row, owner, "constructor", signatures, { kind: "new", access, at: { ...place, generics: new Generics(type.type, rows) }, receiver: null });
    }

    // Writes the names of the types in each module. A name that the module has already gets a number.
    #render() {
        const known = this.homes.byKey, modules = [];
        for (const row of this.#modules.values()) {
            const taken = new Set([...row.items, ...row.passes].map(item => item.name)), refers = new Map();
            const own = row.items.flatMap(item => [item, ...(item.members ?? [])]);
            const texts = [...own.flatMap(item => [item, ...(item.inputs ?? []), ...(item.result === undefined ? [] : [item.result])]), ...row.omitted.flatMap(item => (item.inputs ?? []).flat()).filter(item => item.text !== undefined)];
            const foreign = [...new Set(texts.flatMap(item => marks(item.text)))].map(key => known.get(key)).filter(type => type.home !== row.home);
            for (const type of foreign.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.key < b.key ? -1 : 1)) {
                let name = type.name;
                for (let count = 2; taken.has(name); count += 1) name = type.name + "_" + count;
                taken.add(name);
                refers.set(type.key, name);
            }
            for (const item of texts) item.text = unmark(item.text, key => refers.get(key) ?? known.get(key).name);
            // A program can also import the names of the reader, such as `Name_Object`.
            for (const [id, name] of refers) if (row.absent.includes(name)) row.passes.push({ name, id });
            const absent = row.absent.filter(name => !taken.has(name));
            const { instance, module, native, content, origin } = row.home;
            modules.push({ instance, module, native, content, origin, libraries: row.libraries, items: row.items, refers: [...refers].map(([id, name]) => ({ name, id })),
                passes: row.passes, facts: row.facts, omitted: row.omitted, absent, links: row.links });
        }
        return modules;
    }
}

export { find };
