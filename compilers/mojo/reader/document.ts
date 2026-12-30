// What `mojo doc` says about a package, as rows.
// Not here: the form of the text (`json`), what a type means (`signatures`), a name as a name of Tsonic (`homes`).
// Design: LLD 06 section 3.
import { existsSync } from "node:fs";
import { dirname, join as joinPath } from "node:path";
import { has, modulePath } from "./homes";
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
    readonly position: uint32;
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

    constructor(name: string, row: ObjectValue, callbacks: Set<string>, position: uint32) {
        this.position = position;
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
                const position = result.len();
                result.push(new DocFunction(value.text("name"), overload, callbacks, position));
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

// The name above a top-level src directory is the name Mojo uses in qualified paths.
class SourcePackage {
    readonly root: string;
    readonly prefix: string;
    readonly name: string;

    constructor(path: string) {
        let folder = dirname(path);
        let prefix = "";
        let name = "";
        let root = folder;
        while (existsSync(joinPath(folder, "__init__.mojo"))) {
            const parent = dirname(folder);
            if (parent === folder) {
                break;
            }
            const parts = folder.split("/");
            root = folder;
            name = parts[parts.len() - 1];
            if (name === "src" && !existsSync(joinPath(parent, "__init__.mojo"))) {
                name = parts[parts.len() - 2];
            }
            prefix = `/${name}${prefix}`;
            folder = parent;
        }
        this.root = root;
        this.name = name;
        this.prefix = prefix;
    }

    // Only a path inside this source package can name another file of it.
    defining(path: string): string {
        const parts = path.split("/");
        if (this.name.isEmpty() || parts.len() < 3 || parts[0] !== "" || parts[1] !== this.name) {
            return "";
        }
        for (const part of parts.slice(2)) {
            if (part.isEmpty() || part.contains(".") || part.contains("\\")) {
                return "";
            }
        }
        if (parts.len() === 3) {
            return joinPath(this.root, "__init__.mojo");
        }
        const base = joinPath(this.root, parts.slice(2, parts.len() - 1).join("/"));
        return existsSync(`${base}.mojo`) ? `${base}.mojo` : joinPath(base, "__init__.mojo");
    }
}

// Follow inferred bounds only for requested members. Never scan the other files of the package.
function bounds(row: ObjectValue, names: string[], owner: SourcePackage, paths: mut<Set<string>>): void {
    for (const fn of row.list("functions")) {
        if (!is<ObjectValue>(fn) || (names.len() !== 0 && !has(names, fn.text("name")))) {
            continue;
        }
        for (const overload of fn.list("overloads")) {
            if (!is<ObjectValue>(overload)) {
                continue;
            }
            for (const parameter of overload.list("parameters")) {
                if (!is<ObjectValue>(parameter) || parameter.text("passingKind") !== "inferred") {
                    continue;
                }
                const path = owner.defining(parameter.text("path"));
                if (path !== "" && existsSync(path)) {
                    paths.insert(path);
                }
            }
        }
    }
}

/** Where the reader gets what `mojo doc` prints. The command supplies it. */
export interface Documents {
    /**
     * The document of an installed package, or of a source file if `root` is not empty. `root` is the outermost folder of
     * the package with the file. Fails with the text of Mojo.
     */
    printed(this: mut<this>, path: string, root: string): string;
}

export class PackageDocuments {
    private supplied: Documents;
    private rows: Map<string, ObjectValue>;

    constructor(supplied: owned<Documents>) {
        this.supplied = move(supplied);
        this.rows = new Map<string, ObjectValue>();
    }

    private read(this: mut<PackageDocuments>, path: string, inputs: mut<string[]>): void {
        if (!this.rows.containsKey(path)) {
            inputs.push(path);
            this.rows.set(path, jsonOf(this.supplied.printed(path, new SourcePackage(path).root)));
        }
    }

    source(
        this: mut<PackageDocuments>,
        path: string,
        module: string,
        names: string[],
        inputs: mut<string[]>,
    ): DocModule[] {
        this.read(path, inputs);
        const owner = new SourcePackage(path);
        let paths = new Set<string>();
        paths.insert(path);
        const row: borrow<ObjectValue | null> = this.rows[path].object("decl");
        if (row === null || row.text("kind") !== "module") {
            return [];
        }
        bounds(row, names, owner, paths);
        for (const struct of row.list("structs")) {
            if (is<ObjectValue>(struct) && has(names, struct.text("name"))) {
                bounds(struct, [], owner, paths);
            }
        }
        let callbacks = new Set<string>();
        for (const file of paths) {
            this.read(file, inputs);
            const document: borrow<ObjectValue | null> = this.rows[file].object("decl");
            if (document !== null) {
                const location = new SourcePackage(file);
                traits(document, location.prefix, callbacks);
            }
        }
        const source: borrow<ObjectValue | null> = this.rows[path].object("decl");
        if (source === null) {
            return [];
        }
        const name = source.text("name");
        const declared = owner.prefix.isEmpty() ? name : modulePath(owner.prefix.split("/").slice(1).join("."), name);
        return [new DocModule(declared, source, callbacks, module)];
    }

    /** The modules of an installed package. */
    installed(this: mut<PackageDocuments>, path: string): DocModule[] {
        const whole = jsonOf(this.supplied.printed(path, ""));
        let modules: DocModule[] = [];
        const row: borrow<ObjectValue | null> = whole.object("decl");
        if (row !== null) {
            let callbacks = new Set<string>();
            traits(row, "", callbacks);
            collect(row, "", modules, callbacks);
        }
        return move(modules);
    }
}
