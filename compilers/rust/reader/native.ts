import { Link } from "./links";

export class Match {
    readonly link: Link | null;
    readonly error: string;
    constructor(link: owned<Link | null>, error: owned<string>) {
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
    for (const form of link.conversions) {
        if (form.contains("param(")) {
            return new Match(null, link.path + ": unbound native conversion parameter");
        }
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
    closed.result = instantiate(link.result, closed, link.names, true);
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

    constructor(result: owned<string>) {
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
    const inner = result.after(result.start(), "origins<");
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
export function compareFunction(matched: owned<Match>, declared: Declared, executor: string): Match {
    const { link, error } = move(matched);
    if (link === null) {
        return new Match(null, error);
    }
    let chosen = move(link);
    selectTextResult(chosen, declared.result);
    const issue = difference(chosen, declared, executor);
    if (!issue.isEmpty()) {
        return new Match(null, issue);
    }
    return new Match(move(chosen), "");
}

function selectTextResult(link: mut<Link>, result: string): void {
    const optional = result === "string | null";
    if ((!optional && result !== "string") || link.conversions.len() !== link.inputs.len() + 1) {
        return;
    }
    const last = link.inputs.len();
    if (link.conversions[last] !== (optional ? "option(borrow)" : "borrow")) {
        return;
    }
    if (withoutOrigin(link.result) === "borrow<" + result + ">") {
        link.conversions[last] = optional ? "option(copy-str)" : "copy-str";
        link.result = result;
    }
}

function difference(link: Link, declared: Declared, executor: string): string {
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
