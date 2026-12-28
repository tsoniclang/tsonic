import ts from "typescript";
import { Choices } from "./choices.mjs";
import { Generics } from "./generics.mjs";
import { mark, marks } from "./homes.mjs";
import { fewest, isName, placesOf, unfit } from "./inputs.mjs";
import { given as ofLibrary, returned } from "./origins.mjs";
import { bounds, isOpen, mentions, never, parts } from "./types.mjs";

const F = ts.TypeFlags, S = ts.SymbolFlags;
const has = (type, flags) => (type.flags & flags) !== 0;
const absent = F.Null | F.Undefined | F.Void;
const primitives = [[F.StringLike | F.TemplateLiteral | F.StringMapping, "string", "text"], [F.NumberLike, "float64", "number"], [F.BooleanLike, "boolean", "truth"]];
const everything = ["text", "number", "truth", "list", "function", "object"];
// The parts of a union in the order of their tests at run time.
const order = ["text", "number", "truth", "bytes", "list", "function", "error", "object"];

const same = { kind: "same" };
export const refuse = reason => ({ text: null, reason });
export const inside = (at, name) => ({ ...at, name: at.name + "_" + name, depth: at.depth + 1 });
const deeper = at => ({ ...at, depth: at.depth + 1 });
const held = form => form.held ?? form.text;
const group = (form, text) => !text.startsWith("owned<") && (form.kind === "function" || text.includes(" | ")) ? "(" + text + ")" : text;
const grouped = form => group(form, held(form));
// An input that takes over its value says so around the whole type: `owned<(() => void) | null>`.
export function nullable(form, empty) {
    const inner = form.text.match(/^owned<(.*)>$/s)?.[1], text = group(form, inner ?? form.text) + " | null";
    return { ...form, nullable: form, text: inner === undefined ? text : "owned<" + text + ">", held: inner === undefined ? undefined : text, convert: { kind: "nullable", empty, of: form.convert } };
}

function literal(type) {
    if (type.isStringLiteral() || type.isNumberLiteral()) return type.value;
    return has(type, F.BooleanLiteral) ? type.intrinsicName === "true" : undefined;
}

// The forms of types. `at` is the place that asks: what type parameters stand for, a module and a name for types without
// one, and the depth. `take` is the direction from the library to the program, and `give` the one to the library.
export class Forms {
    constructor(checker, probes, homes, reached, lost) {
        this.checker = checker;
        this.probes = probes;
        this.homes = homes;
        // The objects of libraries that the program can have. Only these are forms of an input.
        this.reached = reached;
        // Why a type was not found.
        this.lost = lost;
        this.data = new Map();
        this.choices = new Choices(checker, homes);
    }

    fits(type, target) { return this.checker.isTypeAssignableTo(type, target); }
    native(type) { return this.checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation); }

    // A primitive type, also one with a brand, such as `string & { id: true }`. Every text is a `string & {}`, which TypeScript
    // has beside a list of values to say that others are possible.
    #primitive(type) {
        const found = primitives.find(([flags]) => has(type, flags) || (type.isIntersection() && type.types.some(item => has(item, flags))));
        if (found === undefined) return null;
        const [flags, text, kind] = found, whole = type.isIntersection() && type.types.some(item => has(item, flags) && literal(item) === undefined && this.fits(item, type));
        return { text, kind, branded: !whole && (type.isIntersection() || has(type, F.TemplateLiteral | F.StringMapping)) };
    }

    take(type, at) {
        if (at.depth > 6) return refuse("a type that contains itself");
        const row = at.generics.row(type);
        if (row !== undefined) return row.name === undefined ? this.take(row.type, deeper(at)) : this.#open(row);
        if (has(type, F.TypeParameter)) return refuse("a type parameter of another declaration");
        if (type.intrinsicName === "error") return refuse(this.lost);
        if (has(type, F.Never)) return { text: "never", kind: "never", convert: same, copy: true };
        if (has(type, F.Any | F.Unknown | F.NonPrimitive) || this.#isAnything(type)) return { text: "Unknown", kind: "unknown", convert: { kind: "unknown" }, copy: true };
        const settled = this.#awaited(type);
        if (settled !== null) return this.#task(settled, at);
        const all = parts(type), given = all.filter(part => !has(part, absent)), found = new Map();
        if (given.length === 0) return all.some(part => has(part, F.Null)) ? refuse("a type that is always empty") : { text: "void", kind: "void", convert: same, copy: true };
        for (const part of given) {
            const made = this.#takeOne(part, at);
            if (made.text === null) return made;
            found.set(made.text, made);
        }
        const form = this.#union([...found.values()]);
        if (form.text === null || given.length === all.length) return form;
        // An Unknown can be empty itself.
        return form.kind === "unknown" ? form : nullable(form, "both");
    }

    // What `T | Promise<T>` gives if the program waits for it, or null for another type.
    #awaited(type) {
        if (!type.isUnion()) return null;
        const promises = type.types.filter(part => this.#settled(part) !== null), others = type.types.filter(part => this.#settled(part) === null);
        return promises.length === 0 || others.every(part => has(part, F.Undefined | F.Null)) ? null : this.checker.getAwaitedType(type) ?? null;
    }

    #task(settled, at) {
        const made = this.take(settled, inside(at, "value"));
        return made.text === null ? made : { text: "Task<" + made.text + ">", places: made.places, element: made, kind: "promise", convert: { kind: "task", of: made.convert }, copy: false };
    }

    #open(row) { return { text: row.name, kind: "type", convert: { kind: "type", index: row.index }, copy: false }; }

    // `{}` accepts every value.
    #isAnything(type) { return has(type, F.Object) && !type.isClassOrInterface() && ["text", "number", "truth", "list", "function"].every(kind => this.fits(this.probes[kind], type)); }

    #union(forms) {
        if (forms.length === 1) return forms[0];
        const kinds = forms.map(form => form.kind);
        if (kinds.includes("type")) return refuse("a union with a type parameter");
        if (forms.some(form => form.made)) return refuse("a union with a class");
        if (kinds.includes("unknown") || kinds.includes("promise")) return refuse("a union with a type that cannot be told apart");
        const open = forms.some(({ convert }) => convert.kind === "list" && convert.of.kind === "type");
        if (kinds.includes("bytes") && open) return refuse("a union of bytes and a list that can be bytes");
        if (new Set(kinds.map(kind => kind === "error" ? "object" : kind)).size !== kinds.length) return refuse("a union of types that cannot be told apart");
        const sorted = forms.toSorted((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
        return { text: sorted.map(grouped).join(" | "), kind: "union", alternatives: sorted, convert: { kind: "union", of: sorted.map(form => ({ test: form.kind, form: form.convert })) },
            calls: sorted.some(form => form.calls === true), places: sorted.some(form => form.places !== undefined) ? sorted.flatMap(form => form.places ?? []) : undefined, copy: sorted.every(form => form.copy), values: null };
    }

    #takeOne(type, at) {
        const row = at.generics.row(type);
        if (row !== undefined) return row.name === undefined ? this.take(row.type, deeper(at)) : this.#open(row);
        const simple = this.#primitive(type);
        if (simple !== null) return { ...simple, convert: simple.kind === "text" ? { kind: "text" } : same, copy: true };
        if (isOpen(type)) {
            const bound = bounds(this.checker, type);
            return bound === null ? refuse(this.native(type)) : this.take(bound, deeper(at));
        }
        if (!has(type, F.Object | F.Intersection)) return refuse(this.native(type));
        if (this.fits(type, this.probes.error)) return { text: "Error", kind: "error", convert: { kind: "error" }, copy: false };
        if (this.fits(type, this.probes.anyBytes)) return { text: "uint8[]", kind: "bytes", convert: { kind: "bytes" }, copy: false };
        if (this.checker.isTupleType(type)) return refuse("a tuple");
        if (this.checker.isArrayType(type)) return this.#list(this.take(this.checker.getTypeArguments(type)[0], inside(at, "item")), false);
        const settled = this.#settled(type);
        if (settled !== null) return this.#task(settled, at);
        if (type.getCallSignatures().length > 0) return this.#functionFrom(type, at);
        return this.handle(this.choices.settled(type, at.generics), at);
    }

    // The type that a promise gives, or null for another type.
    #settled(type) {
        const symbol = type.symbol;
        if (symbol === undefined || (symbol !== this.probes.promise.symbol && symbol !== this.probes.thenable.symbol)) return null;
        return this.checker.getTypeArguments(type)[0];
    }

    // The promise in an object that is one and has members of its own, such as `Promise<T> & { text(): … }`.
    promiseIn(type) { return type.isIntersection() ? type.types.find(part => this.#settled(part) !== null) : undefined; }

    #list(item, input) {
        if (item.text === null) return item;
        if (["void", "never"].includes(item.kind)) return refuse("a list of nothing");
        const own = grouped(item) + "[]";
        return { text: !input ? own : item.calls ? "owned<" + own + ">" : "Slice<" + held(item) + ">", held: own, calls: item.calls, places: item.places, kind: "list", element: item, convert: { kind: "list", of: item.convert }, copy: false };
    }

    // Any number of values for `...rest`: the form of one of them, and that of all as one input. Null if one of them has no
    // form of its own.
    remaining(type, list, at) {
        const item = this.giveSingle(type, at, false);
        if (item.text === null || ["void", "never"].includes(item.kind)) return null;
        const all = this.#list(item, true);
        return { one: { ...item, types: [type], values: null }, all: { ...all, rest: true, convert: { ...all.convert, kind: "spread" }, types: [list], values: null } };
    }

    // An object of the library. The program has a name for it, and reads and changes it with functions.
    handle(type, at) {
        const target = type.target ?? type, symbol = this.#named(type), plain = this.isPlain(type), generic = symbol !== null && symbol === type.symbol;
        if (this.checker.getPropertiesOfType(type).length === 0 && this.checker.getIndexInfosOfType(type).length > 0) return refuse("an object with any keys");
        if (symbol === null && mentions(this.checker, type, null)) return refuse("a type without a name that contains a type parameter");
        const chosen = this.#chosen(type);
        if (chosen.reason !== undefined) return chosen;
        const row = this.homes.type(generic && chosen.choice === null ? target : type, symbol, plain, at, chosen.choice);
        row.generics ??= generic && chosen.choice === null ? Generics.ofClass(this.checker, target) : new Generics(row.type);
        row.handle = true;
        return { text: mark(row), kind: "object", identity: row.key, convert: same, copy: true, made: type.getConstructSignatures().length > 0 };
    }

    // The choice of types of a class with type parameters, null for another type, or why there is none.
    #chosen(type) {
        const choice = this.choices.of(type);
        if (choice === null) return { choice };
        if (mentions(this.checker, type, null)) return refuse(this.native(type) + ", whose types the caller chooses");
        return this.choices.endless(type) ? refuse("types inside of each other without an end") : { choice };
    }

    // The declaration that names a type: a class, an interface, or an alias without type arguments.
    #named(type) {
        if (type.symbol !== undefined && type.symbol.flags & (S.Class | S.Interface)) return type.symbol;
        return type.aliasSymbol !== undefined && type.aliasTypeArguments === undefined ? type.aliasSymbol : null;
    }

    // Whether an object has only fields, such as the options of a call. The program makes such objects itself. Fields with any
    // name can be left out, so the class has only those that are named.
    isPlain(type) {
        const members = this.checker.getPropertiesOfType(type), objects = type.isIntersection() ? type.types : [type];
        return members.length > 0 && type.getCallSignatures().length === 0 && type.getConstructSignatures().length === 0
            && objects.every(item => has(item, F.Object) && !(item.symbol?.flags & S.Class) && !((item.symbol?.flags & S.Interface) && (item.symbol.flags & S.Variable)))
            && members.every(item => item.flags & S.Property && !(item.flags & (S.Method | S.Accessor)) && !item.name.startsWith("__@"));
    }

    // An object type without a field that can be there, which a text fits. Beside a list of texts it says that others are
    // possible: `"a" | (Record<never, never> & { _?: never })`.
    #anyOther(type) {
        return has(type, F.Object | F.Intersection) && this.fits(this.probes.text, type)
            && this.checker.getPropertiesOfType(type).every(item => (this.checker.getTypeOfSymbol(item).flags & (F.Undefined | F.Never)) !== 0);
    }

    // The form as an input: one for each part of a union, and what is known about the parts without a form.
    give(type, at) {
        const row = at.generics.row(type), none = { forms: [], others: [], empty: null };
        const other = () => ({ ...none, others: [{ kinds: everything, native: this.native(type) }] });
        if (at.depth > 6) return other();
        if (row?.name !== undefined) return { ...none, forms: [{ ...this.#open(row), types: [type], values: null }] };
        if (row !== undefined) return row.loose ? other() : this.give(row.type, deeper(at));
        if (has(type, F.TypeParameter) || type.intrinsicName === "error") return other();
        if (has(type, F.Any | F.Unknown)) return { ...none, forms: [{ text: "Unknown", kind: "unknown", convert: { kind: "unknown" }, copy: true, types: [type], values: null }] };
        const fixed = { truth: [], text: [], number: [] }, forms = [], others = [], all = parts(type);
        const bytes = all.some(part => has(part, F.Object | F.Intersection) && !this.isPlain(part) && !this.#isAnything(part) && this.fits(this.probes.bytes, part));
        // Two parts can have one form: `string[] | Iterable<string>`.
        const add = made => { if (!["list", "text"].includes(made.kind) || !forms.some(form => form.text === made.text)) forms.push(made); };
        for (const part of all) {
            if (has(part, absent)) continue;
            const simple = this.#primitive(part);
            if (simple === null && all.some(item => item.isStringLiteral()) && this.#anyOther(part)) add({ text: "string", kind: "text", convert: same, copy: true, types: [this.checker.getStringType()], values: null });
            else if (literal(part) !== undefined) fixed[simple.kind].push(part);
            else if (simple?.branded) others.push({ kinds: [simple.kind], native: this.native(part) });
            else if (simple !== null) add({ text: simple.text, kind: simple.kind, convert: same, copy: true, types: [part], values: null });
            else for (const made of this.#giveOne(part, at, bytes)) {
                if (made.text === undefined) others.push(made);
                else add(made);
            }
        }
        if (bytes) forms.push({ text: "Slice<uint8>", held: "uint8[]", kind: "bytes", convert: { kind: "bytes" }, copy: false, types: [this.probes.bytes], values: null });
        for (const [kind, text] of [["truth", "boolean"], ["text", "string"], ["number", "float64"]]) {
            const rows = fixed[kind];
            if (rows.length > 0 && !forms.some(form => form.text === text)) forms.push({ text, kind, convert: same, copy: true, types: rows, values: kind === "truth" && rows.length === 2 ? null : rows.map(literal) });
        }
        const [none1, none2] = [all.some(part => has(part, F.Null)), all.some(part => has(part, F.Undefined | F.Void))];
        return { forms, others, empty: none1 && none2 ? "both" : none1 ? "null" : none2 ? "undefined" : null };
    }

    // Which arguments can fit a type without a form, for some choice of the type parameters.
    #kindsFor(type, at) {
        const { anyText: text, number, truth, anyList: list, anyFunction } = this.probes, known = { text, number, truth, list, function: anyFunction };
        return everything.filter(kind => !Object.hasOwn(known, kind) || !never(this.checker, known[kind], type, [...at.generics.rows.keys()]));
    }

    // The type of the elements if a list can be given for a type that only reads them, or null.
    #listed(type) {
        return type.symbol !== undefined && [this.probes.arrayLike.symbol, this.probes.iterable.symbol].includes(type.symbol) ? this.checker.getTypeArguments(type)[0] : null;
    }

    // The forms of one object type. A row without a text says what is known about it.
    #giveOne(type, at, bytes) {
        const form = made => [{ ...made, types: [type], values: null }], other = kinds => [{ kinds, native: this.native(type) }];
        // An object type can accept each text, such as `Iterable<string>` or `{ length: number }`.
        const text = { text: "string", kind: "text", convert: same, copy: true, types: [this.checker.getStringType()], values: null };
        const row = at.generics.row(type);
        if (row !== undefined) return row.name === undefined ? other(everything) : form(this.#open(row));
        if (has(type, F.BigIntLike | F.ESSymbolLike)) return other([]);
        if (!has(type, F.Object | F.Intersection)) return other(this.#kindsFor(type, at));
        if (this.fits(type, this.probes.error)) return this.fits(this.probes.error, type) ? form({ text: "Error", kind: "error", convert: { kind: "error" }, copy: false }) : other(["object"]);
        if (this.fits(type, this.probes.anyBytes)) return bytes ? [] : other([]);
        if (this.checker.isTupleType(type)) return other(["list"]);
        if (this.checker.isArrayType(type)) {
            const item = this.giveSingle(this.checker.getTypeArguments(type)[0], inside(at, "item"), false);
            return item.text === null ? other(["list"]) : form(this.#list(item, true));
        }
        const read = this.#listed(type);
        if (read !== null) {
            const item = this.giveSingle(read, inside(at, "item"), false), kinds = this.#kindsFor(type, at);
            if (item.text === null) return other(kinds);
            const list = { ...this.#list(item, true), types: [this.checker.createArrayType(read)], values: null }, fits = this.fits(this.probes.text, type);
            return [list, ...fits ? [text] : [], ...other(kinds.filter(kind => kind !== "list" && !(fits && kind === "text")))];
        }
        const settled = this.#settled(type);
        if (settled !== null) {
            const made = has(settled, F.Void | F.Undefined) ? { text: "void", convert: same } : this.giveSingle(settled, inside(at, "value"), false);
            if (made.text === null) return other(["object"]);
            const text = "Task<" + held(made) + ">";
            return form({ text: "owned<" + text + ">", held: text, calls: made.calls, element: made, kind: "promise", convert: { kind: "promise", of: made.convert }, copy: false });
        }
        if (type.symbol === this.probes.callable.symbol) return other(["function"]);
        if (type.getCallSignatures().length > 0) {
            const made = this.#functionsTo(type, at);
            return made === null ? other(["function"]) : made.flatMap(form);
        }
        if (this.isPlain(type)) return this.#data(type, at).flatMap(item => item.text === undefined ? [item] : form(item));
        const kinds = this.#kindsFor(type, at);
        if (kinds.length === everything.length) return other(kinds);
        const made = this.handle(type, at);
        if (made.text !== null && this.reached.has(marks(made.text)[0])) return form(made);
        return this.fits(this.probes.text, type) ? [text, ...other(kinds.filter(kind => kind !== "text"))] : other(kinds);
    }

    // One form for an input inside of another type. A union stays a union there.
    giveSingle(type, at, values) {
        const { forms, others, empty } = this.give(type, { ...at, single: true });
        if (others.length > 0) return refuse(others[0].native);
        if (forms.length === 0) return refuse("a type that is always empty");
        if (forms.some(form => form.values !== null) && (!values || forms.length > 1)) return refuse("a list of values inside of another type");
        const made = this.#union(forms.map(form => ({ ...form, text: held(form), held: undefined })));
        if (made.text === null || empty === null || made.kind === "unknown") return made;
        return nullable(made, empty === "undefined" ? "undefined" : "null");
    }

    // A function of the program that the library calls. It gets the inputs up to the first one without a form.
    #functionsTo(type, at) {
        const [signature, another] = type.getCallSignatures();
        if (another !== undefined || signature.typeParameters !== undefined || this.checker.getPropertiesOfType(type).length > 0) return null;
        const inputs = [], names = new Set();
        const [places, ...more] = placesOf(this.checker, signature);
        // The places of a union are those that all its parts have, and only the ones in front of it are surely there.
        for (const [index, item] of (more.length > 0 ? places.slice(0, signature.parameters.length - 1) : places).entries()) {
            const { rest, list } = item;
            if (item.open) break;
            const made = this.take(rest ? list : item.type, inside(at, item.name));
            if (made.text === null || ["void", "never", "promise"].includes(made.kind)) break;
            const name = names.has(item.name) ? "input" + index : item.name;
            names.add(name);
            // The program can keep a function that it gets, and so can the library.
            inputs.push({ name, form: made.places === undefined ? made : { ...made, text: "owned<" + made.text + ">" }, rest });
        }
        const result = signature.getReturnType(), given = parts(result).filter(part => !has(part, F.Undefined | F.Void | F.Never | F.Any | F.Unknown)), results = [];
        if (has(result, F.Never)) results.push({ text: "never", convert: same });
        if (at.single && given.length > 0) {
            const made = this.giveSingle(result, inside(at, "result"), false);
            if (made.text !== null) results.push(made);
        } else if (!has(result, F.Never) && given.length < parts(result).length) results.push({ text: "void", convert: same });
        if (!at.single && given.some(part => !has(part, F.Null))) {
            const { forms, empty } = this.give(result, inside(at, "result"));
            for (const row of forms.filter(row => row.values === null)) {
                const plain = { ...row, text: held(row), held: undefined };
                results.push(empty === "null" ? nullable(plain, "null") : plain);
            }
        }
        if (results.length === 0) return null;
        return results.map(row => {
            const text = "(" + inputs.map(item => item.name + ": " + item.form.text).join(", ") + ") => " + returned(inputs, row);
            return { text: "owned<" + text + ">", held: text, calls: true, kind: "function", copy: false,
                callback: { inputs: inputs.map(item => item.form), result: row },
                convert: { kind: "function", inputs: inputs.map(item => item.form.convert), rest: inputs.at(-1)?.rest === true, result: row.convert } };
        });
    }

    // A function that the library gives. The inputs that can be left out are left out. `places` has a row for each input of
    // it and of the functions that it gives, in the order of the text: whether the library gets a function there. Only a form with a function in it has places.
    #functionFrom(type, at) {
        const [signature, another] = type.getCallSignatures();
        if (another !== undefined) return refuse("a function with several signatures");
        if (signature.typeParameters !== undefined) return refuse("a generic function");
        const object = unfit(this.checker, signature, null), [places, ...more] = placesOf(this.checker, signature), inputs = [];
        if (object !== null) return refuse("a function that needs an object of the type " + object);
        if (more.length > 0 || places.at(-1)?.open) return refuse("a function whose number of inputs is not known");
        for (const item of places.slice(0, fewest(places))) {
            const made = this.giveSingle(item.type, inside(at, item.name), false);
            if (made.text === null) return refuse("a function with an input that has no form");
            inputs.push({ name: item.name, form: made.calls === true ? { ...made, text: "owned<" + made.text + ">" } : made });
        }
        const result = this.take(signature.getReturnType(), inside(at, "result"));
        if (result.text === null) return refuse("a function whose result is " + result.reason);
        const args = inputs.map(({ name, form }) => ({ ...form, name }));
        const { texts, text, origin } = ofLibrary(args, result, at.generics.open.map(item => item.name));
        return { text: "(" + inputs.map((item, index) => item.name + ": " + texts[index]).join(", ") + ") => " + text, kind: "function", copy: true,
            callback: { inputs: args, result, texts, origin },
            places: [...inputs.map(item => item.form.calls === true), ...result.places ?? []],
            convert: { kind: "function", inputs: inputs.map(item => item.form.convert), rest: false, result: result.convert } };
    }

    // The class for an object that the program makes, and the object of the library if the program can have one.
    #data(type, at) {
        const generic = type.target?.typeParameters !== undefined, chosen = this.#chosen(type), symbol = generic && !chosen.choice ? null : this.#named(type), own = { kinds: ["object"], native: this.native(type) };
        if (chosen.reason !== undefined || symbol === null && mentions(this.checker, type, null)) return [own];
        const row = this.homes.type(type, symbol, false, at, chosen.choice), found = [];
        let fields = this.data.get(row);
        if (fields === undefined) {
            // A type that contains itself finds this row while its fields are read.
            this.data.set(row, null);
            const owner = { ...at, home: row.home, name: row.name, depth: at.depth + 1 };
            fields = this.checker.getPropertiesOfType(type).map(item => this.#field(item, owner)).filter(field => field !== null);
            this.data.set(row, fields);
        }
        if (fields === null || fields.some(item => item.reason !== null && !item.optional)) found.push(own);
        else {
            const used = fields.filter(item => item.form !== null), functions = used.some(item => item.form.calls === true);
            row.copy = used.every(item => item.form.copy);
            found.push({ text: functions ? "owned<" + mark(row) + ">" : mark(row), held: mark(row), calls: functions, kind: "object", identity: row.key, convert: { kind: "data", id: row.key }, copy: row.copy });
        }
        if (symbol !== null) {
            const object = this.homes.type(type, symbol, true, at, chosen.choice);
            if (this.reached.has(object.key)) found.push(this.handle(type, at));
        }
        return found;
    }

    #field(symbol, at) {
        const optional = (symbol.flags & S.Optional) !== 0, type = this.checker.getTypeOfSymbol(symbol), name = symbol.name;
        const row = { name, optional, form: null, values: null, fixed: undefined, reason: null }, given = parts(type).filter(part => !has(part, absent));
        if (given.length === 0) {
            if (optional) return { ...row, reason: "a field that is always empty" };
            // A missing key already gives undefined.
            return has(type, F.Null) ? { ...row, fixed: null } : null;
        }
        if (!optional && parts(type).length === 1 && literal(type) !== undefined) return { ...row, fixed: literal(type) };
        if (!isName(name)) return { ...row, reason: "a field whose name is no identifier" };
        const made = this.giveSingle(type, inside(at, name), true);
        if (made.text === null) return { ...row, reason: made.reason };
        const values = made.values ?? null;
        if (!optional) return { ...row, form: made, values, convert: made.convert };
        // A field that can be left out is passed only with a value, so its conversion never meets an empty one.
        const empty = made.convert.kind === "nullable";
        return { ...row, form: empty ? made : nullable(made, "undefined"), values, convert: empty ? made.convert.of : made.convert };
    }
}
