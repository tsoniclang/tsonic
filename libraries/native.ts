import { Library, Link } from "./links";

// Rustdoc signatures carry synthetic argument names. Match each position
// against the checked callback, preserving the outer ownership mode.
export class CallbackShape {
    readonly position: uint32;
    readonly result: string;
    readonly ownedInput: boolean;
    readonly during: boolean;
    inputs: string[];

    constructor(position: uint32, result: string, ownedInput: boolean, during: boolean) {
        this.position = position;
        this.result = result;
        this.ownedInput = ownedInput;
        this.during = during;
        this.inputs = [];
    }

    matches(actual: string): boolean {
        // Rust can own the adapter while it borrows the source for this call.
        const wrapped = this.ownedInput || (this.during && actual.startsWith("owned<("));
        let prefix = wrapped ? "owned<(" : "(";
        for (let i: uint32 = 0; i < this.inputs.count; i += 1) {
            if (i !== 0) prefix += ", ";
            prefix += `arg${i}: `;
            const text = this.inputs[i];
            const ownedText = "owned<" + text + ">";
            if ((text === "string" || text === "string | null") && actual.startsWith(prefix + ownedText)) {
                prefix += ownedText;
            } else prefix += text;
        }
        return actual === prefix + ") => " + this.result + (wrapped ? ">" : "");
    }
}

export class Declaration {
    classes: Set<string>;
    ownerArguments: string[];
    callbacks: CallbackShape[];
    readonly path: string;
    readonly result: string;
    readonly fails: boolean;
    readonly waits: boolean;
    receiver: boolean;
    inputs: string[];
    names: string[];
    bounds: string[];
    parameters: string[];
    arguments: string[];
    requires: string;

    constructor(path: string, ordinal: uint32, result: string, fails: boolean, waits: boolean) {
        this.classes = new Set<string>();
        this.ownerArguments = [];
        this.callbacks = [];
        this.path = ordinal === 0 ? path : `${path}_${ordinal}`;
        this.result = result;
        this.fails = fails;
        this.waits = waits;
        this.receiver = false;
        this.inputs = [];
        this.names = [];
        this.bounds = [];
        this.parameters = [];
        this.arguments = [];
        this.requires = "";
    }

    input(this: mut<Declaration>, name: string, form: string): void {
        this.names.add(name);
        this.inputs.add(form);
    }

    substitute(this: mut<Declaration>, parameter: string, argument: string): void {
        this.parameters.add(parameter);
        this.arguments.add(argument);
    }
}

export class Match {
    readonly link: Link | null;
    readonly error: string;
    constructor(link: owned<Link | null>, error: string) {
        this.link = move(link);
        this.error = error;
    }
}

// Type names and input names occupy separate namespaces. Only the second
// argument of a loan or origins form refers to an input.
function instantiate(text: string, link: Link, names: string[], types: boolean): string {
    let result = "";
    let token = "";
    let depth: uint32 = 0;
    let loan: uint32 = 0;
    let origin = false;
    for (const code of text + " ") {
        const ch = string.fromCode(code) ?? "";
        if (!",<>[]()|;: ={}".contains(ch)) { token += ch; continue; }
        if (ch === "<") {
            depth += 1;
            if (token === "borrow" || token === "mut" || token === "origins") { loan = depth; }
        }
        if (origin) { result += substitute(token, link.names, names); }
        else if (!types || (ch === ":" && depth !== 0 && token.startsWith("arg"))) { result += token; }
        else { result += substitute(token, link.parameters, link.arguments); }
        if (ch === "," && depth === loan && loan !== 0) { origin = true; }
        if (ch === ">" && depth !== 0) {
            if (depth === loan) { loan = 0; origin = false; }
            depth -= 1;
        }
        result += ch;
        token = "";
    }
    return result.trim();
}

function substitute(name: string, keys: string[], values: string[]): string {
    for (let i: uint32 = 0; i < keys.count; i += 1) {
        if (name === keys[i]) { return values[i]; }
    }
    return name;
}

function scalarArgument(name: string): boolean {
    return name === "boolean" || name === "int8" || name === "uint8" ||
        name === "int16" || name === "uint16" || name === "int32" || name === "uint32" ||
        name === "int64" || name === "uint64" || name === "float16" || name === "bfloat16" ||
        name === "float32" || name === "float64";
}

// Substitution at a type leaf is independent of its container. A
// temporary String may be lent during the call but cannot be its result.
function conversions(link: Link, closed: mut<Link>): string {
    for (let i: uint32 = 0; i < link.conversions.count; i += 1) {
        let form = link.conversions[i];
        for (let k: uint32 = 0; k < link.parameters.count; k += 1) {
            const parameter = link.parameters[k];
            const text = closed.arguments[k] === "string";
            form = form.replaceAll("param(" + parameter + ")", text ? "string" : "direct");
            if (!text || i === link.inputs.count) { continue; }
            const spelling = link.inputs[i];
            if (spelling === "owned<" + parameter + ">") { form = "string"; }
            if (spelling === parameter && form === "&") {
                if (link.result.contains("borrow<") || link.result.contains("origins<") || link.result.contains("mut<")) {
                    return "returned loan could point into a temporary String";
                }
                form = "ref-string";
            }
            if ((form === "&" && spelling.startsWith(parameter + "[")) ||
                (form === "&mut" && spelling.startsWith("mut<" + parameter + "[")) ||
                spelling === "mut<" + parameter + ">" || spelling === "Slice<" + parameter + ">" ||
                spelling === "mut<Slice<" + parameter + ">>") { return "a loan would point into converted string storage"; }
        }
        if (form.contains("param(")) { return "unbound native conversion parameter"; }
        closed.conversions[i] = form === "option(direct)" ? "direct" : form;
    }
    return "";
}

// Only the leading arguments are method arguments in the Rust call.
export function closeMember(link: Link, actuals: string[], owner: Link, argumentsOfOwner: string[]): Match {
    if (link.parameters.count !== actuals.count || owner.parameters.count !== argumentsOfOwner.count) {
        return new Match(null, link.path + ": wrong method or owner argument count");
    }
    let combined = link.copy();
    let values: string[] = [];
    for (const argument of actuals) values.add(argument);
    for (const parameter of owner.parameters) combined.parameters.add(parameter);
    for (const argument of argumentsOfOwner) values.add(argument);
    return closeLink(combined, values);
}

// Keep the cached template independent of every reached application.
export function closeLink(link: Link, actuals: string[]): Match {
    if (link.parameters.count !== actuals.count || link.arguments.count !== 0) {
        return new Match(null, link.path + ": wrong type argument count or already closed");
    }
    let closed = link.copy();
    for (const actual of actuals) {
        if (actual.trim().isEmpty) { return new Match(null, link.path + ": empty type argument"); }
        closed.arguments.add(actual);
    }
    if (actuals.count === 0) { return new Match(move(closed), ""); }
    if (link.conversions.count !== link.inputs.count + 1) {
        return new Match(null, link.path + ": missing conversions");
    }
    const problem = conversions(link, closed);
    if (!problem.isEmpty) { return new Match(null, link.path + ": " + problem); }
    for (let i: uint32 = 0; i < link.inputs.count; i += 1) {
        let text = instantiate(link.inputs[i], closed, link.names, true);
        for (let k: uint32 = 0; k < actuals.count; k += 1) {
            if (link.inputs[i] !== "owned<" + link.parameters[k] + ">") { continue; }
            if (scalarArgument(actuals[k])) { text = actuals[k]; }
        }
        closed.inputs[i] = text;
    }
    const result = instantiate(link.result, closed, link.names, true);
    closed.result = result;
    if (result === "string" && link.result !== result) { closed.conversions[link.inputs.count] = "string"; }
    closed.bounds = [];
    for (const constraint of link.bounds) {
        const bound = instantiate(constraint, closed, link.names, true);
        if (!link.proven.has(bound)) closed.bounds.add(bound);
    }
    return new Match(move(closed), "");
}

function signature(receiver: boolean, inputs: string[], result: string, waits: boolean, fails: boolean): string {
    const mode = receiver ? "method" : "function";
    const prefix = waits ? "async " : "";
    const suffix = fails ? " (can fail)" : "";
    return prefix + mode + "(" + inputs.join(", ") + "): " + result + suffix;
}

function disagreement(declaration: Declaration, link: Link, reason: string): string {
    const expected = signature(declaration.receiver, declaration.inputs, declaration.result, declaration.waits, declaration.fails);
    const found = signature(link.receiver, link.inputs, link.result, link.waits, link.immediate !== "none" || link.error !== "none");
    if (expected === found) return declaration.path + ": " + reason + ". Signature " + expected;
    return declaration.path + ": " + reason + ". Expected " + expected + " from the declaration, found " + found + " in Rust.";
}

function difference(declaration: Declaration, link: Link, checkBounds: boolean): string {
    if (link.receiver !== declaration.receiver) { return "receiver mode"; }
    if (link.inputs.count !== declaration.inputs.count) return "input count";
    if (declaration.names.count !== link.names.count) return `expected ${declaration.names.count} input names, found ${link.names.count}`;
    if (link.immediate !== "none" && !declaration.fails) { return "undeclared failure"; }
    if (link.waits !== declaration.waits) { return "waiting for the result"; }
    if (link.unsafe && declaration.requires.isEmpty) { return "missing safety condition"; }
    for (let i: uint32 = 0; i < link.inputs.count; i += 1) {
        const actual = instantiate(link.inputs[i], link, declaration.names, false);
        if (actual === declaration.inputs[i]) continue;
        let matches = false;
        for (const shape of declaration.callbacks) {
            if (shape.position === i && shape.matches(actual)) matches = true;
        }
        if (!matches) return `input ${i + 1} differs`;
    }
    const result = instantiate(link.result, link, declaration.names, false);
    if (result !== declaration.result) { return "result differs"; }
    if (!checkBounds) { return ""; }
    for (const required of link.bounds) {
        let found = false;
        for (const given of declaration.bounds) { if (given === required) { found = true; } }
        if (!found) { return "missing bound " + required; }
    }
    return "";
}

export function compare(lib: Library, declaration: Declaration): Match {
    return select(lib, declaration, null);
}

// A reached program supplies arguments in declaration order. Selection
// validates the resulting bounds on Rust representations at the call site.
export function compareAt(lib: Library, declaration: Declaration, actuals: string[]): Match {
    return select(lib, declaration, actuals);
}

function select(lib: Library, declaration: Declaration, supplied: string[] | null): Match {
    if (!lib.error.isEmpty) { return new Match(null, lib.error); }
    let found: uint32 | null = null;
    for (let i: uint32 = 0; i < lib.items.count; i += 1) {
        if (lib.items[i].path !== declaration.path) { continue; }
        if (found !== null) { return new Match(null, "Repeated native declaration " + declaration.path); }
        found = i;
    }
    if (found === null) {
        for (const omitted of lib.omissions) {
            if (omitted.id === lib.instance + "::" + declaration.path) { return new Match(null, omitted.reason); }
        }
        return new Match(null, "No native operation " + declaration.path);
    }
    for (const dependency of lib.items[found].dependencies) {
        const id = lib.standards.get(dependency);
        if (id !== null && !declaration.classes.has(id)) {
            return new Match(null, declaration.path + ": expected the standard type " + dependency);
        }
    }
    const template: borrow<Link> = lib.items[found].link;
    if (supplied !== null) {
        if (declaration.ownerArguments.count === 0) return compareTypes(closeLink(template, supplied), declaration, false);
        const owner = lib.items[found].owner;
        for (const item of lib.items) {
            if (!item.type || item.id !== owner) continue;
            let closed = closeMember(template, supplied, item.link, declaration.ownerArguments);
            return compareTypes(move(closed), declaration, false);
        }
        return new Match(null, declaration.path + ": missing generic owner or wrong owner argument count");
    }
    if (template.parameters.count !== declaration.parameters.count || declaration.parameters.count !== declaration.arguments.count) {
        return new Match(null, declaration.path + ": wrong type argument count");
    }
    let actuals: string[] = [];
    for (const parameter of template.parameters) {
        let argument = "";
        for (let i: uint32 = 0; i < declaration.parameters.count; i += 1) {
            if (parameter === declaration.parameters[i]) { argument = declaration.arguments[i]; }
        }
        if (argument.isEmpty) { return new Match(null, declaration.path + ": missing type argument " + parameter); }
        actuals.add(argument);
    }
    return compareTypes(closeLink(template, actuals), declaration, true);
}

export function compareTypes(matched: owned<Match>, declaration: Declaration, checkBounds: boolean): Match {
    const link: borrow<Link | null> = matched.link;
    if (link === null) { return new Match(null, matched.error); }
    const reason = difference(declaration, link, checkBounds);
    if (!reason.isEmpty) { return new Match(null, disagreement(declaration, link, reason)); }
    return move(matched);
}

// Only actual Rust value fields have a mapping. Private containment
// fields in a foreign description have no corresponding Rust member.
export function compareClass(link: Link, actuals: string[], fields: { name: string, type: string }[]): string {
    if (fields.count === 0) return "";
    if (link.parameters.count !== actuals.count) return link.path + ": wrong type argument count";
    let closed = link.copy();
    for (const actual of actuals) closed.arguments.add(actual);
    let native = new Map<string, string>();
    for (const member of link.fields) {
        if (native.has(member.source)) return link.path + " repeats field " + member.source;
        native.set(member.source, member.type);
    }
    for (const field of fields) {
        const template = native.get(field.name);
        if (template === null) return link.path + " lacks public field " + field.name;
        const found = instantiate(template, closed, link.names, true);
        if (field.type !== found) {
            return link.path + " field " + field.name + " expects " + field.type + ", found " + found;
        }
    }
    return "";
}
