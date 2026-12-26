import { application, dependency, feature, documentation } from "./tool";
import { describe } from "./describe";
import { Library, Link } from "./links";

export function local(folder: string, modules: string[], name: string): Library {
    return describe("crate::" + name, application(folder, modules));
}

export function installed(folder: string, packageFolder: string, module: string): Library {
    const resolved = dependency(folder, packageFolder);
    if (!resolved[0].isEmpty) { return refused(module, resolved[0]); }
    const alias = resolved[1];
    if (!module.isEmpty) {
        const reason = feature(folder, alias, module);
        if (!reason.isEmpty) { return refused(module, reason); }
    }
    const path = alias + (module.isEmpty ? "" : "::" + module);
    return describe(path, documentation(folder, alias));
}

function refused(module: string, reason: string): Library {
    let lib = new Library(module);
    lib.code = "RUST_LINK";
    lib.error = reason;
    return move(lib);
}

export class Declaration {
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

// Replace whole names, never a prefix of another type or origin.
function instantiate(text: string, declaration: Declaration, link: Link): string {
    let result = "";
    let token = "";
    for (const code of text + " ") {
        const ch = string.fromCode(code) ?? "";
        if (",<>[]()|;: ={}".contains(ch)) {
            result += substitution(token, declaration, link) + ch;
            token = "";
        } else { token += ch; }
    }
    return result.trim();
}

function substitution(name: string, declaration: Declaration, link: Link): string {
    if (name.isEmpty) { return ""; }
    for (let i: uint32 = 0; i < declaration.parameters.count; i += 1) {
        if (name === declaration.parameters[i]) { return declaration.arguments[i]; }
    }
    for (let i: uint32 = 0; i < link.names.count; i += 1) {
        if (name === link.names[i]) { return declaration.names[i]; }
    }
    return name;
}

function difference(declaration: Declaration, link: Link): string {
    if (link.receiver !== declaration.receiver) { return "receiver mode"; }
    if (link.inputs.count !== declaration.inputs.count || declaration.names.count !== link.names.count) { return "input count"; }
    if (link.error !== "none" && !declaration.fails) { return "undeclared failure"; }
    if (link.waits !== declaration.waits) { return "waiting for the result"; }
    if (link.unsafe && declaration.requires.isEmpty) { return "missing safety condition"; }
    for (let i: uint32 = 0; i < link.inputs.count; i += 1) {
        const actual = instantiate(link.inputs[i], declaration, link);
        if (actual !== declaration.inputs[i]) { return `input ${i} needs ${actual}, found ${declaration.inputs[i]}`; }
    }
    const result = instantiate(link.result, declaration, link);
    if (result !== declaration.result) { return "result needs " + result + ", found " + declaration.result; }
    for (const bound of link.bounds) {
        const required = instantiate(bound, declaration, link);
        let found = false;
        for (const given of declaration.bounds) { if (given === required) { found = true; } }
        if (!found) { return "missing bound " + required; }
    }
    return "";
}

export function compare(lib: Library, declaration: Declaration): Match {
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
    const link: borrow<Link> = lib.items[found].link;
    const reason = difference(declaration, link);
    if (!reason.isEmpty) { return new Match(null, declaration.path + ": " + reason); }
    return new Match(link.copy(), "");
}

export function compareClass(lib: Library, path: string, identity: boolean, fields: string[]): string {
    if (!lib.error.isEmpty) { return lib.error; }
    let known = false;
    let matched = new Set<string>();
    for (const item of lib.items) {
        if (item.path === path && item.type) {
            known = true;
            if (identity && !item.equality) { return path + " needs PartialEq for identity"; }
        }
        if (item.owner !== lib.instance + "::" + path || item.field.isEmpty) { continue; }
        matched.add(item.name + ": " + item.field);
    }
    if (!known) { return "No public struct " + path; }
    for (const field of fields) {
        if (!matched.has(field)) { return path + " lacks field " + field; }
    }
    return "";
}
