import { Link } from "./links";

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
        const ch = fromCode(code.code) ?? "";
        if (!",<>[]()|;: ={}".contains(ch)) {
            token += ch;
            continue;
        }
        if (ch === "<") {
            depth += 1;
            if (token === "borrow" || token === "mut" || token === "origins") {
                loan = depth;
            }
        }
        if (origin) {
            result += substitute(token, link.names, names);
        } else if (!types || (ch === ":" && depth !== 0 && token.startsWith("arg"))) {
            result += token;
        } else {
            result += substitute(token, link.parameters, link.arguments);
        }
        if (ch === "," && depth === loan && loan !== 0) {
            origin = true;
        }
        if (ch === ">" && depth !== 0) {
            if (depth === loan) {
                loan = 0;
                origin = false;
            }
            depth -= 1;
        }
        result += ch;
        token = "";
    }
    return result.trim();
}

function substitute(name: string, keys: string[], values: string[]): string {
    for (let i: uint32 = 0; i < keys.len(); i += 1) {
        if (name === keys[i]) {
            return values[i];
        }
    }
    return name;
}

function scalarArgument(name: string): boolean {
    return (
        name === "char" ||
        name === "boolean" ||
        name === "int8" ||
        name === "uint8" ||
        name === "int16" ||
        name === "uint16" ||
        name === "int32" ||
        name === "uint32" ||
        name === "int128" ||
        name === "uint128" ||
        name === "int64" ||
        name === "uint64" ||
        name === "float16" ||
        name === "bfloat16" ||
        name === "float32" ||
        name === "float64"
    );
}

// Substitution at a type leaf is independent of its container. A
// temporary String may be lent during the call but cannot be its result.
function conversions(link: Link, closed: mut<Link>): string {
    for (let i: uint32 = 0; i < link.conversions.len(); i += 1) {
        let form = link.conversions[i];
        for (let k: uint32 = 0; k < link.parameters.len(); k += 1) {
            const parameter = link.parameters[k];
            const text = closed.arguments[k] === "string";
            form = form.replaceAll("param(" + parameter + ")", text ? "string" : "direct");
            if (!text || i === link.inputs.len()) {
                continue;
            }
            const spelling = link.inputs[i];
            if (spelling === "owned<" + parameter + ">") {
                form = "string";
            }
            if (spelling === parameter && form === "&") {
                if (
                    link.result.contains("borrow<") ||
                    link.result.contains("origins<") ||
                    link.result.contains("mut<")
                ) {
                    return "returned loan could point into a temporary String";
                }
                form = "ref-string";
            }
            if (
                (form === "&" && spelling.startsWith(parameter + "[")) ||
                (form === "&mut" && spelling.startsWith("mut<" + parameter + "[")) ||
                spelling === "mut<" + parameter + ">" ||
                spelling === "Slice<" + parameter + ">" ||
                spelling === "mut<Slice<" + parameter + ">>"
            ) {
                return "a loan would point into converted string storage";
            }
        }
        if (form.contains("param(")) {
            return "unbound native conversion parameter";
        }
        closed.conversions[i] = form === "option(direct)" ? "direct" : form;
    }
    return "";
}

// Only the leading arguments are method arguments in the Rust call.
export function closeMember(link: Link, actuals: string[], owner: Link, argumentsOfOwner: string[]): Match {
    if (link.parameters.len() !== actuals.len() || owner.parameters.len() !== argumentsOfOwner.len()) {
        return new Match(null, link.path + ": wrong method or owner argument count");
    }
    let combined = link.copy();
    let values: string[] = [];
    for (const argument of actuals) {
        values.push(argument);
    }
    for (const parameter of owner.parameters) {
        combined.parameters.push(parameter);
    }
    for (const argument of argumentsOfOwner) {
        values.push(argument);
    }
    return closeLink(combined, values);
}

// Keep the cached template independent of every reached application.
export function closeLink(link: Link, actuals: string[]): Match {
    if (link.parameters.len() !== actuals.len() || link.arguments.len() !== 0) {
        return new Match(null, link.path + ": wrong type argument count or already closed");
    }
    let closed = link.copy();
    for (const actual of actuals) {
        if (actual.trim().isEmpty()) {
            return new Match(null, link.path + ": empty type argument");
        }
        closed.arguments.push(actual);
    }
    if (actuals.len() === 0) {
        return new Match(move(closed), "");
    }
    if (link.conversions.len() !== link.inputs.len() + 1) {
        return new Match(null, link.path + ": missing conversions");
    }
    const problem = conversions(link, closed);
    if (!problem.isEmpty()) {
        return new Match(null, link.path + ": " + problem);
    }
    for (let i: uint32 = 0; i < link.inputs.len(); i += 1) {
        let text = instantiate(link.inputs[i], closed, link.names, true);
        for (let k: uint32 = 0; k < actuals.len(); k += 1) {
            if (link.inputs[i] !== "owned<" + link.parameters[k] + ">") {
                continue;
            }
            if (scalarArgument(actuals[k])) {
                text = actuals[k];
            }
        }
        closed.inputs[i] = text;
    }
    const result = instantiate(link.result, closed, link.names, true);
    closed.result = result;
    if (result === "string" && link.result !== result) {
        closed.conversions[link.inputs.len()] = "string";
    }
    closed.bounds = [];
    for (const constraint of link.bounds) {
        const bound = instantiate(constraint, closed, link.names, true);
        if (!link.proven.contains(bound)) {
            closed.bounds.push(bound);
        }
    }
    return new Match(move(closed), "");
}

// Replaces whole names in the text of a type.
export function renamed(text: string, names: Map<string, string>): string {
    let result = "";
    let token = "";
    for (const code of text + " ") {
        const ch = fromCode(code.code) ?? "";
        if (!",<>[]()|;: ={}".contains(ch)) {
            token += ch;
            continue;
        }
        result += (names.get(token) ?? token) + ch;
        token = "";
    }
    return result.trim();
}

// The types of a function as its declaration in TypeScript states them. Classes have their Rust names here.
export class Declared {
    inputs: string[];
    result: string;

    constructor(result: string) {
        this.inputs = [];
        this.result = result;
    }
}

function signature(inputs: string[], result: string): string {
    return "(" + inputs.join(", ") + "): " + result;
}

// The declaration owns the inputs that a returned loan depends on. Rust checks them in the emitted call.
function withoutOrigin(result: string): string {
    const loan = result.startsWith("borrow<") || result.startsWith("mut<");
    if (!loan && !result.startsWith("origins<")) {
        return result;
    }
    const at = result.findLast(", ");
    const inner = result.start().after("origins<");
    if (at === null) {
        return result;
    }
    return inner === null ? result.slice(result.start(), at) + ">" : result.slice(inner, at);
}

// The types alone: without the names of the inputs of a callback, without `owned` and `once`, which the conversion of the
// call decides, without the marker `Send`, and without the executor that the adapter adds to a callback.
function typesOnly(text: string, executor: string): string {
    let result = "";
    let token = "";
    let kept: boolean[] = [];
    let previous = "";
    for (const code of text + " ") {
        const ch = fromCode(code.code) ?? "";
        if (!",<>[]()|;: ={}&".contains(ch)) {
            token += ch;
            continue;
        }
        const named = ch === ":" && token.startsWith("arg");
        const wraps = ch === "<" && (token === "owned" || token === "once");
        if (!named && !wraps) {
            result += token;
        }
        if (ch === "<") {
            kept.push(!wraps);
        }
        const closes = ch === ">" && previous !== "=" ? (kept.pop() ?? true) : true;
        if (!named && !wraps && closes) {
            result += ch;
        }
        token = "";
        previous = ch;
    }
    result = result.replaceAll(" & Send", "").replaceAll("( ", "(").replaceAll("  ", " ").trim();
    return executor.isEmpty() ? result : result.replaceAll(`(${executor})`, "()").replaceAll(`, ${executor})`, ")");
}

// The types of a declared function against those of the Rust function that it names. Rust itself resolves an input of
// the form `impl Trait`.
export function compareFunction(link: Link, declared: Declared, executor: string): string {
    const found = typesOnly(withoutOrigin(link.result), executor);
    const expected = typesOnly(declared.result, "");
    let native: string[] = [];
    let wanted: string[] = [];
    let reason = "";
    for (let i: uint32 = 0; i < declared.inputs.len(); i += 1) {
        const want = typesOnly(declared.inputs[i], "");
        const have = i < link.inputs.len() ? typesOnly(link.inputs[i], executor) : "nothing";
        wanted.push(want);
        native.push(have);
        if (reason.isEmpty() && want !== have && !have.contains("impl ")) {
            reason = `input ${i + 1}`;
        }
    }
    if (reason.isEmpty() && found !== expected) {
        reason = "the result";
    }
    if (reason.isEmpty()) {
        return "";
    }
    const declaration = signature(wanted, expected);
    return `${link.path}: ${reason} differs. The declaration has ${declaration}, and Rust has ${signature(native, found)}.`;
}

export function compareClass(link: Link, actuals: string[], fields: { name: string; type: string }[]): string {
    if (fields.len() === 0) {
        return "";
    }
    if (link.parameters.len() !== actuals.len()) {
        return link.path + ": wrong type argument count";
    }
    let closed = link.copy();
    for (const actual of actuals) {
        closed.arguments.push(actual);
    }
    let native = new Map<string, string>();
    for (const member of link.fields) {
        if (native.containsKey(member.source)) {
            return link.path + " repeats field " + member.source;
        }
        native.set(member.source, member.type);
    }
    for (const field of fields) {
        const template = native.get(field.name);
        if (template === null) {
            return link.path + " lacks public field " + field.name;
        }
        const found = instantiate(template, closed, link.names, true);
        if (field.type !== found) {
            return link.path + " field " + field.name + " expects " + field.type + ", found " + found;
        }
    }
    return "";
}
