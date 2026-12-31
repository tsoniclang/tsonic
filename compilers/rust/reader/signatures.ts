import { Document } from "./document";
import { Json } from "./json";

export function argumentsOf(j: Json, path: uint32): uint32[] {
    let result: uint32[] = [];
    const list = j.get(j.get(path, "args"), "angle_bracketed");
    for (const arg of j.children(j.get(list, "args"))) {
        const type = j.get(arg, "type");
        if (type !== 0 || j.get(arg, "lifetime") === 0) {
            result.push(type);
        }
    }
    return move(result);
}

export function associated(j: Json, path: uint32, name: string): uint32 {
    const list = j.get(j.get(path, "args"), "angle_bracketed");
    for (const row of j.children(j.get(list, "constraints"))) {
        if (j.field(row, "name") === name) {
            return j.get(j.get(j.get(row, "binding"), "equality"), "type");
        }
    }
    return 0;
}

export function nativePath(doc: Document, path: uint32): string {
    const id = doc.json.field(path, "id");
    const name = doc.canonical(id);
    return name.isEmpty() ? doc.json.field(path, "path") : name;
}

export function parameter(j: Json, pair: uint32): uint32 {
    return j.next(pair, j.first(pair));
}

export function nameOf(j: Json, pair: uint32, position: uint32, primitive: boolean): string {
    const name = j.text(j.first(pair));
    if (name === "self") {
        return primitive ? "arg0" : "this";
    }
    if (name.isEmpty() || name === "_" || name.split(" ").len() > 1 || name.split("(").len() > 1) {
        return `arg${position}`;
    }
    return spelling(name);
}

export function spelling(name: string): string {
    switch (name) {
        case "arguments":
        case "await":
        case "break":
        case "case":
        case "catch":
        case "class":
        case "const":
        case "continue":
        case "debugger":
        case "default":
        case "delete":
        case "do":
        case "else":
        case "enum":
        case "eval":
        case "export":
        case "extends":
        case "false":
        case "finally":
        case "for":
        case "function":
        case "if":
        case "implements":
        case "import":
        case "in":
        case "instanceof":
        case "interface":
        case "let":
        case "new":
        case "null":
        case "package":
        case "private":
        case "protected":
        case "public":
        case "return":
        case "static":
        case "super":
        case "switch":
        case "this":
        case "throw":
        case "true":
        case "try":
        case "typeof":
        case "var":
        case "void":
        case "while":
        case "with":
        case "yield":
            return name + "_";
        default:
            return name;
    }
}

export function scalar(name: string): string {
    if (name === "bool") {
        return "boolean";
    }
    if (name === "f32") {
        return "float32";
    }
    if (name === "f64") {
        return "float64";
    }
    if (name === "i8") {
        return "int8";
    }
    if (name === "i16") {
        return "int16";
    }
    if (name === "i32") {
        return "int32";
    }
    if (name === "i128") {
        return "int128";
    }
    if (name === "i64") {
        return "int64";
    }
    if (name === "u8") {
        return "uint8";
    }
    if (name === "u16") {
        return "uint16";
    }
    if (name === "u32") {
        return "uint32";
    }
    if (name === "u128") {
        return "uint128";
    }
    if (name === "u64") {
        return "uint64";
    }
    return "";
}

export function runtime(name: string): string {
    if (name === "tsonic_runtime::F16" || name === "tsonic_runtime::small::F16") {
        return "float16";
    }
    if (name === "tsonic_runtime::BF16" || name === "tsonic_runtime::small::BF16") {
        return "bfloat16";
    }
    if (name === "tsonic_runtime::Text" || name === "tsonic_runtime::text::Text") {
        return "string";
    }
    if (name === "tsonic_runtime::Position" || name === "tsonic_runtime::position::Position") {
        return "Position";
    }
    if (name === "tsonic_runtime::Failure" || name === "tsonic_runtime::fault::Failure") {
        return "Error";
    }
    if (name === "tsonic_runtime::Unknown" || name === "tsonic_runtime::unknown::Unknown") {
        return "Unknown";
    }
    return "";
}

// A direct implementation uses the owner's parameters with the same names and order.
// Renamed, specialized and reordered parameters require explicit substitution.
function matches(doc: Document, owner: uint32, impl: uint32): boolean {
    const j: borrow<Json> = doc.json;
    const path = j.get(j.get(impl, "for"), "resolved_path");
    if (path === 0 || doc.inner(doc.item(j.field(path, "id"))) !== owner) {
        return false;
    }
    const args = j.get(j.get(path, "args"), "angle_bracketed");
    const actual = j.children(j.get(args, "args"));
    const params = j.children(j.get(j.get(owner, "generics"), "params"));
    if (params.len() !== actual.len()) {
        return false;
    }
    for (let i: uint32 = 0; i < actual.len(); i += 1) {
        const name = j.field(params[i], "name");
        const kind = j.get(params[i], "kind");
        if (j.get(kind, "lifetime") !== 0) {
            if (j.field(actual[i], "lifetime") !== name) {
                return false;
            }
        } else if (j.get(kind, "type") === 0 || j.field(j.get(actual[i], "type"), "generic") !== name) {
            return false;
        }
    }
    return true;
}

function dependent(j: Json, row: uint32): boolean {
    if (j.key(row) === "qualified_path") {
        return true;
    }
    for (const child of j.children(row)) {
        if (dependent(j, child)) {
            return true;
        }
    }
    return false;
}

export function projection(doc: Document, owner: uint32, row: uint32): uint32 {
    const j: borrow<Json> = doc.json;
    const trait = j.get(row, "trait");
    const id = j.field(trait, "id");
    if (id.isEmpty() || j.field(j.get(row, "self_type"), "generic") !== "Self") {
        return 0;
    }
    if (j.first(j.get(row, "args")) !== 0 || j.first(j.get(trait, "args")) !== 0) {
        return 0;
    }
    let result: uint32 = 0;
    for (const key of j.children(j.get(owner, "impls"))) {
        const impl = doc.inner(doc.item(j.text(key)));
        const bound = j.get(impl, "trait");
        if (j.field(bound, "id") !== id || j.field(impl, "is_negative") === "true") {
            continue;
        }
        if (j.kind(j.get(impl, "blanket_impl")) !== "null" || j.first(j.get(bound, "args")) !== 0) {
            continue;
        }
        if (!matches(doc, owner, impl)) {
            continue;
        }
        for (const ref of j.children(j.get(impl, "items"))) {
            const item = doc.item(j.text(ref));
            if (j.field(item, "name") !== j.field(row, "name")) {
                continue;
            }
            const inner = doc.inner(item);
            if (j.key(inner) !== "assoc_type") {
                continue;
            }
            if (result !== 0 || j.first(j.get(j.get(inner, "generics"), "params")) !== 0) {
                return 0;
            }
            result = j.get(inner, "type");
            if (result === 0 || dependent(j, result)) {
                return 0;
            }
        }
    }
    return result;
}

// Rustdoc also indexes implementations on the trait's argument types.
export function onType(doc: Document, implementation: uint32, item: uint32): boolean {
    const j: borrow<Json> = doc.json;
    const target = j.get(implementation, "for");
    const primitive = j.field(target, "primitive");
    if (!primitive.isEmpty()) {
        const inner = doc.inner(item);
        return j.key(inner) === "primitive" && j.field(inner, "name") === primitive;
    }
    const path = j.get(target, "resolved_path");
    return path !== 0 && doc.item(j.field(path, "id")) === item;
}

export function qualifiedTrait(j: Json, trait: uint32, name: string): string {
    if (name.isEmpty()) {
        return "";
    }
    let parameters: string[] = [];
    const angle = j.get(j.get(trait, "args"), "angle_bracketed");
    for (const arg of j.children(j.get(angle, "args"))) {
        if (j.get(arg, "type") !== 0) {
            parameters.push("_");
        }
    }
    return parameters.len() === 0 ? name : name + "<" + parameters.join(",") + ">";
}

export class Form {
    dependencies: string[];
    text: string;
    conversion: string;
    bindingOnly: string;
    error: string;
    immediate: string;
    failure: string;
    itemFailure: string;
    origin: string;
    binder: string;
    // Open type parameters carried in this application, including Self.
    typeArguments: string[];
    payload: string;
    waits: boolean;
    copy: boolean;
    callback: string;
    staticBound: boolean;
    sendBound: boolean;
    pointer: boolean;

    constructor(text: string, conversion: string) {
        this.dependencies = [];
        this.text = text;
        this.conversion = conversion;
        this.bindingOnly = "";
        this.error = "";
        this.immediate = "none";
        this.failure = "none";
        this.itemFailure = "";
        this.origin = "";
        this.binder = "";
        this.typeArguments = [];
        this.payload = "";
        this.waits = false;
        this.copy = false;
        this.callback = "";
        this.staticBound = false;
        this.sendBound = false;
        this.pointer = false;
    }
}

export function missing(reason: string): Form {
    let form = new Form("", "");
    form.error = reason;
    return move(form);
}

export function direct(text: string, copy: boolean): Form {
    let form = new Form(text, "direct");
    form.copy = copy;
    return move(form);
}
