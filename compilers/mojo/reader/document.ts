// What `mojo doc` says about a package, as rows.
// Not here: the form of the text (`json`), what a type means (`signatures`), a name as a name of Tsonic (`homes`).
// Design: LLD 06 section 3.
import { existsSync } from "node:fs";
import { dirname, join as joinPath } from "node:path";
import { documentation } from "./tool";
import { modulePath } from "./homes";
import { ObjectValue, Value, jsonOf } from "@command/package/metadata";

// `convention` is `imm`, `mut`, `var`, `deinit` or `ref`. `passing` is `pos`, `pos_or_kw`, `kw` or `implicit`.
export class DocInput {
    readonly name: string;
    readonly type: string;
    readonly path: string;
    readonly convention: string;
    readonly passing: string;
    // Whether a call can leave it out.
    readonly given: boolean;

    positional(): boolean {
        return !this.given && (this.passing === "pos" || this.passing === "pos_or_kw");
    }

    constructor(row: ObjectValue) {
        this.name = row.text("name");
        this.type = row.text("type");
        this.path = row.text("path");
        this.convention = row.text("convention");
        this.passing = row.text("passingKind");
        this.given = row.text("default") !== "";
    }
}

// A type parameter and its bound: a trait, or the type of a value such as `Int`. One that is not `inferred` has to be written in a call.
export class DocParameter {
    readonly name: string;
    readonly bound: string;
    readonly inferred: boolean;
    readonly given: boolean;
    // The path of the synchronous invocation trait in this document, or empty.
    readonly callback: string;
    readonly path: string;

    constructor(row: ObjectValue, callbacks: Set<string>) {
        this.name = row.text("name");
        this.bound = row.text("type");
        this.inferred = row.text("passingKind") === "inferred";
        this.given = row.text("default") !== "";
        const path = row.text("path");
        this.path = path;
        this.callback = callbacks.contains(path) ? path : "";
    }
}

// One overload of a function or a method.
export class DocFunction {
    readonly name: string;
    readonly signature: string;
    readonly inputs: DocInput[];
    readonly parameters: DocParameter[];
    // Empty if there is no result.
    readonly result: string;
    readonly resultPath: string;
    readonly raises: boolean;
    readonly waits: boolean;
    // A function of a struct without an object.
    readonly fixed: boolean;
    // The documentation.
    readonly text: string;

    constructor(name: string, row: ObjectValue, callbacks: Set<string>) {
        this.name = name;
        this.signature = row.text("signature");
        let inputs: DocInput[] = [];
        for (const value of row.list("args")) {
            // The object that a constructor makes stands beside the inputs.
            if (is<ObjectValue>(value) && value.text("convention") !== "out") {
                inputs.push(new DocInput(value));
            }
        }
        this.inputs = move(inputs);
        let parameters: DocParameter[] = [];
        for (const value of row.list("parameters")) {
            if (is<ObjectValue>(value)) {
                parameters.push(new DocParameter(value, callbacks));
            }
        }
        this.parameters = move(parameters);
        const result: borrow<ObjectValue | null> = row.object("returns");
        this.resultPath = result === null ? "" : result.text("path");
        this.result = result === null ? "" : result.text("type");
        this.raises = row.truth("raises");
        this.waits = row.truth("async");
        this.fixed = row.truth("isStatic");
        this.text = `${row.text("summary")} ${row.text("description")}`;
    }
}

export class DocField {
    readonly name: string;
    readonly type: string;
    constructor(row: ObjectValue) {
        this.name = row.text("name");
        this.type = row.text("type");
    }
}

export class DocStruct {
    readonly name: string;
    readonly parameters: DocParameter[];
    // The names of its traits.
    readonly traits: string[];
    readonly movable: boolean;
    readonly implicitCopy: boolean;
    readonly identifiable: boolean;
    readonly deinitable: boolean;
    readonly fields: DocField[];
    readonly functions: DocFunction[];

    constructor(row: ObjectValue, callbacks: Set<string>) {
        this.name = row.text("name");
        let parameters: DocParameter[] = [];
        for (const value of row.list("parameters")) {
            if (is<ObjectValue>(value)) {
                parameters.push(new DocParameter(value, callbacks));
            }
        }
        this.parameters = move(parameters);
        let traits: string[] = [];
        let movable = false;
        let implicitCopy = false;
        let identifiable = false;
        let deinitable = false;
        for (const value of row.list("parentTraits")) {
            if (!is<ObjectValue>(value)) {
                continue;
            }
            traits.push(value.text("name"));
            const path = value.text("path");
            if (path === "/std/traits/copyable/ImplicitlyCopyable") {
                implicitCopy = true;
            }
            if (path === "/std/builtin/identifiable/Identifiable") {
                identifiable = true;
            }
            if (path === "/std/traits/movable/Movable") {
                movable = true;
            }
            if (path === "/std/traits/deinitable/Deinitable") {
                deinitable = true;
            }
        }
        this.movable = movable;
        this.implicitCopy = implicitCopy;
        this.identifiable = identifiable;
        this.deinitable = deinitable;
        this.traits = move(traits);
        let fields: DocField[] = [];
        for (const value of row.list("fields")) {
            if (is<ObjectValue>(value)) {
                fields.push(new DocField(value));
            }
        }
        this.fields = move(fields);
        this.functions = functionsOf(row, callbacks);
    }
}

// `path` has points between its names, for example `std.math`.
export class DocModule {
    readonly path: string;
    // Local type references in the document use the original module name.
    readonly declared: string;
    readonly tokens: Map<string, string>;
    readonly functions: DocFunction[];
    readonly structs: DocStruct[];

    constructor(path: string, row: ObjectValue, callbacks: Set<string>, source: string) {
        this.declared = path;
        const local = `/${path.split(".").join("/")}`;
        let tokens = new Map<string, string>();
        for (const trait of row.list("traits")) {
            if (!is<ObjectValue>(trait)) {
                continue;
            }
            const key = `${local}/${trait.text("name")}`;
            if (!callbacks.contains(key)) {
                continue;
            }
            const methods = functionsOf(trait, callbacks);
            if (methods.len() !== 1) {
                continue;
            }
            const method: borrow<DocFunction> = methods[0];
            if (
                method.name !== "invoke" ||
                !method.raises ||
                method.waits ||
                method.fixed ||
                method.inputs.len() !== 2 ||
                method.result !== "" ||
                method.inputs[0].name !== "self" ||
                method.inputs[0].convention !== "imm" ||
                method.parameters.len() !== 0 ||
                !method.inputs[1].positional()
            ) {
                continue;
            }
            const token: borrow<DocInput> = method.inputs[1];
            if (token.convention === "imm" && token.path === `${local}/${token.type}`) {
                tokens.set(key, token.type);
            }
        }
        this.tokens = move(tokens);
        this.path = source.isEmpty() ? path : source;
        this.functions = functionsOf(row, callbacks);
        let structs: DocStruct[] = [];
        for (const value of row.list("structs")) {
            if (is<ObjectValue>(value)) {
                structs.push(new DocStruct(value, callbacks));
            }
        }
        this.structs = move(structs);
    }
}

function functionsOf(row: ObjectValue, callbacks: Set<string>): DocFunction[] {
    let result: DocFunction[] = [];
    for (const value of row.list("functions")) {
        if (!is<ObjectValue>(value)) {
            continue;
        }
        for (const overload of value.list("overloads")) {
            if (is<ObjectValue>(overload)) {
                result.push(new DocFunction(value.text("name"), overload, callbacks));
            }
        }
    }
    return move(result);
}

// A bounded read callback has one synchronous invoke method. Its exact path
// identifies the bound, independently of the trait name or source file.
function invokes(trait: ObjectValue): boolean {
    let found = false;
    for (const method of trait.list("functions")) {
        if (!is<ObjectValue>(method) || method.text("name") !== "invoke") {
            continue;
        }
        for (const row of method.list("overloads")) {
            if (!is<ObjectValue>(row) || found || row.truth("async") || row.truth("isStatic")) {
                return false;
            }
            const inputs = row.list("args");
            if (inputs.len() === 0 || row.list("parameters").len() !== 0) {
                return false;
            }
            const receiver: borrow<Value> = inputs[0];
            if (
                !is<ObjectValue>(receiver) ||
                receiver.text("name") !== "self" ||
                receiver.text("convention") !== "imm"
            ) {
                return false;
            }
            found = true;
        }
    }
    return found;
}

function traits(row: ObjectValue, folder: string, callbacks: mut<Set<string>>): void {
    const name = row.text("name");
    const path = name === "__init__" ? folder : `${folder}/${name}`;
    for (const trait of row.list("traits")) {
        if (!is<ObjectValue>(trait)) {
            continue;
        }
        if (invokes(trait)) {
            callbacks.insert(`${path}/${trait.text("name")}`);
        }
    }
    for (const item of row.list("modules")) {
        if (is<ObjectValue>(item)) {
            traits(item, path, callbacks);
        }
    }
    for (const item of row.list("packages")) {
        if (is<ObjectValue>(item)) {
            traits(item, path, callbacks);
        }
    }
}

function collect(row: ObjectValue, folder: string | null, modules: mut<DocModule[]>, callbacks: Set<string>): void {
    const name = row.text("name");
    // null skips the documented package root as one name, including any dots.
    const path = folder === null ? "" : folder === "" ? name : modulePath(folder, name);
    if (row.text("kind") === "module") {
        modules.push(new DocModule(path, row, callbacks, ""));
    }
    for (const value of row.list("modules")) {
        if (is<ObjectValue>(value)) {
            collect(value, path, modules, callbacks);
        }
    }
    for (const value of row.list("packages")) {
        if (is<ObjectValue>(value)) {
            collect(value, path, modules, callbacks);
        }
    }
}

// A file documented by itself still has qualified type paths when it is in a package.
function sourcePackage(path: string): string {
    let folder = dirname(path);
    let prefix = "";
    while (existsSync(joinPath(folder, "__init__.mojo"))) {
        const parts = folder.split("/");
        const parent = dirname(folder);
        if (parent === folder) {
            break;
        }
        prefix = `/${parts[parts.len() - 1]}${prefix}`;
        folder = parent;
    }
    return prefix;
}

// The modules of a package, in the order of the text.
export function documentOf(
    folder: string,
    path: string,
    beside: string,
    relative: boolean,
    source: string,
): DocModule[] {
    let text: string;
    try {
        text = documentation(folder, path, beside);
    } catch (error) {
        if (error.message.contains("error: unable to locate module 'std'")) {
            throw new Error("Mojo could not find std. Run the command with pixi run.");
        }
        throw move(error);
    }
    const whole = jsonOf(text);
    let modules: DocModule[] = [];
    const row: borrow<ObjectValue | null> = whole.object("decl");
    if (row !== null) {
        let callbacks = new Set<string>();
        const prefix = source.isEmpty() ? "" : sourcePackage(path);
        traits(row, prefix, callbacks);
        if (source.isEmpty()) {
            collect(row, relative ? null : "", modules, callbacks);
        } else if (row.text("kind") === "module") {
            const name = row.text("name");
            const declared = prefix.isEmpty() ? name : modulePath(prefix.split("/").slice(1).join("."), name);
            modules.push(new DocModule(declared, row, callbacks, source));
        }
    }
    return move(modules);
}
