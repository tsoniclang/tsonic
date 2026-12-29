// The description of the names that a program imports from Mojo packages, and what is left out with its reason.
// Not here: the calls of the shared command (`command/describe`), what one overload is in Tsonic (`overloads`).
// Design: LLD 06 sections 4 to 6 and 14.
import { Bindings } from "./bindings";
import { ConditionEvidence, evidence } from "./conditions";
import { dirname } from "node:path";
import { DocFunction, DocInput, DocModule, DocParameter, DocStruct, documentOf, SourceDocuments } from "./document";
import { find, Installation } from "./find";
import { Omission, wholeNumbers } from "./forms";
import { freeName, functionId, has, modulePath } from "./homes";
import { CallbackLink, HandleLink, NativeLink, Requirement } from "./links";
import { CallForm, Overload, overloadsOf, scalarCasts, scalarKeeps } from "./overloads";
import { SourceHandle, sourceHandle, sourceMember } from "./structures";
import { typeText } from "./signatures";
import { independent, needsNothing, pinned, scalarCast, scalarKeep } from "./standard";
import { contentOf, runtime, searched } from "./tool";

// A function: its text in Tsonic, whether it can fail, which inputs it changes, and the condition evidence supplied by Mojo.
export class DescribedFunction {
    readonly id: string;
    readonly name: string;
    readonly native: string;
    readonly text: string;
    readonly fails: boolean;
    readonly changes: boolean[];
    readonly condition: ConditionEvidence;
    readonly anyThread: boolean;
    readonly resultKind: boolean;
    readonly fromReceiver: boolean;
    boundary: string;

    constructor(home: string, row: DocFunction, overload: Overload, version: string, method: boolean) {
        this.id = functionId(home, row.signature, overload.form);
        this.resultKind = overload.resultKind;
        this.fromReceiver = method && !row.fixed && row.result.startsWith("ref[self] ");
        this.boundary = "";
        const initializing = method && row.name === "__init__";
        this.name = initializing ? "constructor" : freeName(row.name);
        this.native = `${home}.${row.name}`;
        const prefix = !method ? "export declare function " : row.fixed && !initializing ? "static " : "";
        this.text = `${prefix}${this.name}${overload.text};`;
        this.fails = row.raises;
        let changes: boolean[] = [];
        for (const change of overload.changes) {
            changes.push(change);
        }
        this.changes = move(changes);
        this.anyThread = !method && independent(home, row.signature, version);
        this.condition = evidence(
            overload.resultKind || needsNothing(home, row.signature, version),
            row.name,
            row.text,
        );
    }
}

export class DescribedOmission {
    readonly id: string;
    readonly name: string;
    readonly reason: string;
    // The number of inputs if no value of a program fits one of them. Otherwise nothing is known, and any call can mean it.
    readonly apart: uint32 | null;

    constructor(id: string, name: string, reason: string, apart: uint32 | null) {
        this.id = id;
        this.name = name;
        this.reason = reason;
        this.apart = apart;
    }
}

export class DescribedHandle {
    readonly link: HandleLink;
    source: SourceHandle | null;
    readonly name: string;
    methods: DescribedFunction[];
    omissions: DescribedOmission[];

    constructor(link: HandleLink) {
        this.link = link;
        this.source = null;
        this.name = freeName(link.name);
        this.methods = [];
        this.omissions = [];
    }
}

// `instance` is the package with its version, and `content` changes with its files.
export class DescribedModule {
    readonly instance: string;
    readonly module: string;
    readonly specifier: string;
    readonly identity: PackageIdentity;
    // The first declaration names a whole overload group for a forwarding module.
    first: Map<string, string>;
    passed: Map<string, string>;
    handles: Map<string, DescribedHandle>;
    functions: DescribedFunction[];
    bindings: Bindings;
    addresses: boolean;
    omissions: DescribedOmission[];

    constructor(instance: string, module: string, identity: PackageIdentity, source: string) {
        this.specifier = source.isEmpty() ? module : source;
        this.instance = instance;
        this.module = module;
        this.identity = identity;
        this.first = new Map<string, string>();
        this.passed = new Map<string, string>();
        this.handles = new Map<string, DescribedHandle>();
        this.functions = [];
        this.bindings = new Bindings();
        this.addresses = false;
        this.omissions = [];
    }
}

// Why a name of a module means nothing.
export class NotFound implements Copy {
    readonly reason: string;
    readonly missingStandard: boolean;

    constructor(reason: string, missingStandard: boolean) {
        this.reason = reason;
        this.missingStandard = missingStandard;
    }
}

// A broken tool environment affects the whole question, including installed sources.
function unreadable(name: string, message: string): NotFound {
    if (message.contains("error: unable to locate module 'std'")) {
        return new NotFound("Mojo could not find std. Run the command with pixi run.", true);
    }
    return new NotFound(`Mojo cannot read ${name}. ${message}`, false);
}

// The identity of a package in the manifest.
export class PackageIdentity implements Copy {
    readonly name: string;
    readonly version: string;
    readonly content: string;

    constructor(name: string, version: string, content: string) {
        this.name = name;
        this.version = version;
        this.content = content;
    }
}

class Library {
    readonly identity: PackageIdentity;
    modules: DocModule[];

    constructor(identity: PackageIdentity, modules: owned<DocModule[]>) {
        this.identity = identity;
        this.modules = move(modules);
    }

    // The positions of the modules in which a name of `specifier` can stand: the module itself, or those directly inside.
    homes(specifier: string, name: string): uint32[] {
        let result: uint32[] = [];
        for (let position: uint32 = 0; position < this.modules.len(); position += 1) {
            const path = this.modules[position].path;
            if (path !== specifier && !inside(path, specifier)) {
                continue;
            }
            if (handleOf(this.modules[position], name, true) !== null) {
                if (path === specifier) {
                    return [position];
                }
                result.push(position);
                continue;
            }
            for (const row of this.modules[position].functions) {
                if (row.name !== name) {
                    continue;
                }
                if (path === specifier) {
                    return [position];
                }
                result.push(position);
                break;
            }
        }
        return move(result);
    }

    // Whether the package has a module or a folder with this name.
    has(specifier: string): boolean {
        for (const module of this.modules) {
            if (module.path === specifier || module.path.startsWith(`${specifier}.`)) {
                return true;
            }
        }
        return false;
    }

    structed(specifier: string, name: string): boolean {
        for (const module of this.modules) {
            if (module.path !== specifier && !inside(module.path, specifier)) {
                continue;
            }
            for (const row of module.structs) {
                if (row.name === name) {
                    return true;
                }
            }
        }
        return false;
    }
}

function inside(path: string, folder: string): boolean {
    return path.startsWith(`${folder}.`) && path.split(".").len() === folder.split(".").len() + 1;
}

// §2.1. A checked source tree keeps its Mojo directory layout in the build.
export class SourceRoot implements Copy {
    readonly path: string;
    readonly name: string;

    constructor(path: string, number: uint32) {
        this.path = path;
        this.name = `tsonic_sources.p${number}`;
    }
}

export class Reader {
    documents: Map<string, DocModule>;
    roots: Map<string, SourceRoot>;
    // Preserve each path as read. The shared writer owns the ordered set.
    inputs: string[];
    // The links of everything that was described.
    links: NativeLink[];
    handles: HandleLink[];
    packages: PackageIdentity[];

    constructor() {
        this.documents = new Map<string, DocModule>();
        this.roots = new Map<string, SourceRoot>();
        this.inputs = [];
        this.links = [];
        this.handles = [];
        this.packages = [];
    }
}

// Retain the original positions of the documented implementations without copying the whole library.
function retain(
    modules: Map<string, DescribedModule>,
    library: mut<Library>,
    documents: mut<Map<string, DocModule>>,
): void {
    while (library.modules.len() > 0) {
        const row = library.modules.pop();
        if (row !== null && modules.containsKey(row.path)) {
            const path = row.path;
            documents.set(path, move(row));
        }
    }
}

export class Descriptions {
    private folder: string;
    private folders: string[];
    private sources: SourceDocuments;
    private libraries: Map<string, Library | NotFound>;
    readonly installation: Installation;
    modules: Map<string, DescribedModule>;

    constructor(folder: string, inputs: mut<string[]>) {
        this.folder = folder;
        this.installation = new Installation(folder, inputs);
        this.folders = searched(folder);
        this.sources = new SourceDocuments(folder, runtime());
        this.libraries = new Map<string, Library | NotFound>();
        this.modules = new Map<string, DescribedModule>();
    }

    // Installed packages are shared by many requests. Transfer their rows only after the last one.
    finish(this: mut<Descriptions>, reader: mut<Reader>): void {
        for (const path of reader.inputs) {
            let library = this.libraries.remove(path);
            if (library !== null && is<Library>(library)) {
                retain(this.modules, library, reader.documents);
            }
        }
    }

    read(this: mut<Descriptions>, specifier: string, names: string[], reader: mut<Reader>): string | NotFound {
        const found = find(specifier, this.folders);
        if (found === null) {
            return new NotFound(
                this.folders.len() === 0
                    ? "There is no environment of pixi here."
                    : `No package in ${this.folders.join(", ")} has this name.`,
                false,
            );
        }
        if (!this.libraries.containsKey(found.path)) {
            reader.inputs.push(found.path);
            const own = found.name === "std" ? pinned : this.installation.version(found.name);
            try {
                const identity = new PackageIdentity(found.name, own, contentOf(found.path));
                this.libraries.set(found.path, new Library(identity, documentOf(this.folder, found.path)));
                reader.packages.push(identity);
            } catch (error) {
                this.libraries.set(found.path, unreadable(found.path, error.message));
            }
        }
        const library: borrow<Library | NotFound> = this.libraries[found.path];
        if (is<NotFound>(library)) {
            return library;
        }
        if (!library.has(specifier)) {
            return new NotFound(`The package ${found.path} has no module ${specifier}.`, false);
        }
        const id = library.identity;
        const instance = id.version === "" ? id.name : `${id.name}@${id.version}`;
        if (!this.modules.containsKey(specifier)) {
            this.modules.set(specifier, new DescribedModule(instance, specifier, id, ""));
        }
        for (const name of names) {
            describe(library, specifier, name, this.modules, reader);
        }
        return instance;
    }

    // The shared command resolved this exact path and checked its root.
    // A file has one module, with the same declarations as an installed one.
    source(
        this: mut<Descriptions>,
        owner: string,
        specifier: string,
        path: string,
        names: string[],
        reader: mut<Reader>,
    ): string | NotFound {
        let root = path;
        for (const part of specifier.split("/")) {
            if (part !== ".") {
                root = dirname(root);
            }
        }
        if (!reader.roots.containsKey(owner)) {
            const index = reader.roots.len();
            reader.roots.set(owner, new SourceRoot(root, index));
        }
        const home = reader.roots[owner];
        if (home.path !== root) {
            return new NotFound(`Two source roots for ${owner}`, false);
        }
        const end = specifier.findLast(".mojo");
        if (end === null) {
            return new NotFound(`Missing Mojo suffix on ${specifier}`, false);
        }
        let module = home.name;
        const relative = specifier.slice(specifier.start(), end);
        for (const part of relative.split("/")) {
            if (part === ".") {
                continue;
            }
            if (part.isEmpty() || part.contains(".") || part.contains("`")) {
                return new NotFound(`Invalid Mojo module component in ${specifier}`, false);
            }
            module = modulePath(module, part);
        }
        if (this.modules.containsKey(module)) {
            return new NotFound(`${specifier} and ${this.modules[module].specifier} name the same Mojo module`, false);
        }
        const instance = `file@${owner}`;
        try {
            const identity = new PackageIdentity(instance, "", contentOf(path));
            const file = this.sources.source(path, module, names, reader.inputs);
            if (file.len() !== 1) {
                return new NotFound(`Mojo did not describe ${specifier} as a module`, false);
            }
            let library = new Library(identity, move(file));
            this.modules.set(module, new DescribedModule(instance, module, identity, specifier));
            for (const name of names) {
                if (!sourceDeclaration(library.modules[0], name, this.modules[module], reader)) {
                    describe(library, module, name, this.modules, reader);
                }
                this.modules[module].bindings.describe(library.modules[0], name, reader.links, reader.handles);
            }
            retain(this.modules, library, reader.documents);
            return instance;
        } catch (error) {
            return unreadable(specifier, error.message);
        }
    }
}

function describe(
    library: Library,
    specifier: string,
    name: string,
    modules: mut<Map<string, DescribedModule>>,
    reader: mut<Reader>,
): void {
    const homes = library.homes(specifier, name);
    if (homes.len() !== 1) {
        if (homes.len() > 1) {
            modules[specifier].omissions.push(
                new DescribedOmission(`${specifier}#${name}`, name, "several modules of the package have it", null),
            );
        } else if (library.structed(specifier, name)) {
            modules[specifier].omissions.push(
                new DescribedOmission(
                    `${specifier}#${name}`,
                    name,
                    "it is a struct. A class in a native file can use it",
                    null,
                ),
            );
        }
        return;
    }
    const home: borrow<DocModule> = library.modules[homes[0]];
    if (!modules.containsKey(home.path)) {
        const instance = modules[specifier].instance;
        modules.set(home.path, new DescribedModule(instance, home.path, library.identity, ""));
    }
    const forward = home.path !== specifier;
    const handle: borrow<DocStruct | null> = handleOf(home, name, true);
    if (handle !== null) {
        describeHandle(library.identity, home.path, handle, modules[home.path], reader);
    } else {
        describeFunctions(specifier, home, name, modules, reader);
    }
    modules[home.path].bindings.describe(home, name, reader.links, reader.handles);
    if (forward && modules[home.path].first.containsKey(name)) {
        const first: string = modules[home.path].first[name];
        modules[specifier].passed.set(freeName(name), first);
    }
}

// Only a unique documented type can establish the identity of a result.
function valueHandle(row: DocStruct): boolean {
    return row.fields.len() === 0 && row.parameters.len() === 0 && row.movable && row.deinitable;
}

// §18. Static use neither creates an instance nor makes its fields public.
function query(method: DocFunction): boolean {
    return method.fixed && method.inputs.len() === 0 && method.parameters.len() === 0 && !method.name.startsWith("_");
}

function staticOwner(row: DocStruct): boolean {
    for (const parameter of row.parameters) {
        if (!parameter.given) {
            return false;
        }
    }
    for (const method of row.functions) {
        if (query(method)) {
            return true;
        }
    }
    return false;
}

function handleOf(home: DocModule, name: string, methods: boolean): borrow<DocStruct | null, home> {
    if (name.isEmpty() || name.startsWith("_")) {
        return null;
    }
    for (const row of home.functions) {
        if (row.name === name) {
            return null;
        }
    }
    let found: uint32 | null = null;
    for (let i: uint32 = 0; i < home.structs.len(); i += 1) {
        const row: borrow<DocStruct> = home.structs[i];
        if (row.name !== name) {
            continue;
        }
        if (found !== null || (!valueHandle(row) && !(methods && staticOwner(row)))) {
            return null;
        }
        found = i;
    }
    if (found === null) {
        return null;
    }
    return home.structs[found];
}

function linked(id: string, module: string, row: DocFunction, owner: string, overload: Overload): NativeLink {
    let link = new NativeLink(id, module, owner, row);
    if (overload.resultKind) {
        link.required.push(new Requirement(row.inputs.len(), [], "DType", 0));
    }
    for (const conversion of overload.conversions) {
        link.conversions.push(conversion);
    }
    return move(link);
}

function describeHandle(
    identity: PackageIdentity,
    home: string,
    row: DocStruct,
    module: mut<DescribedModule>,
    reader: mut<Reader>,
): void {
    if (module.handles.containsKey(row.name)) {
        return;
    }
    const link = new HandleLink(home, row.name, null);
    const path = `${home}.${row.name}`;
    let item = new DescribedHandle(link);
    let known = new Set<string>();
    let repeated = new Set<string>();
    let queries = new Set<string>();
    for (const method of row.functions) {
        if (query(method) && !queries.insert(method.name)) {
            repeated.insert(method.name);
        }
    }
    for (const method of row.functions) {
        if (method.name.startsWith("_")) {
            continue;
        }
        if (method.fixed) {
            if (!query(method)) {
                continue;
            }
            if (repeated.contains(method.name)) {
                const id = functionId(path, method.signature, `omitted${item.omissions.len()}`);
                item.omissions.push(
                    new DescribedOmission(id, freeName(method.name), "several static methods have these inputs", null),
                );
                continue;
            }
        } else if (!valueHandle(row) || method.inputs.len() === 0 || method.inputs[0].name !== "self") {
            continue;
        }
        const call = new CallForm(row.name, "", identity.name === "std");
        const overloads = overloadsOf(method, call);
        if (is<Omission>(overloads)) {
            const id = functionId(path, method.signature, `omitted${item.omissions.len()}`);
            item.omissions.push(
                new DescribedOmission(
                    id,
                    freeName(method.name),
                    overloads.reason,
                    overloads.apart && !method.fixed ? method.inputs.len() - 1 : null,
                ),
            );
            continue;
        }
        for (const overload of overloads) {
            if (!known.insert(`${method.name}#${overload.form}`)) {
                continue;
            }
            const described = new DescribedFunction(path, method, overload, identity.version, true);
            reader.links.push(linked(described.id, home, method, row.name, overload));
            item.methods.push(move(described));
        }
    }
    reader.handles.push(link);
    module.first.set(row.name, link.id);
    module.handles.set(row.name, move(item));
}

function describeFunctions(
    specifier: string,
    home: DocModule,
    name: string,
    modules: mut<Map<string, DescribedModule>>,
    reader: mut<Reader>,
): void {
    const identity = modules[home.path].identity;
    const declared = modules[home.path].first.containsKey(name);
    // By the types of the inputs: the row that is described. One without a conversion comes first.
    let known = new Set<string>();
    let omitted = new Map<string, uint32>();
    for (const converts of [false, true]) {
        for (const row of home.functions) {
            if (row.name !== name) {
                continue;
            }
            const local = row.resultPath === `/${home.declared.split(".").join("/")}/${row.result}`;
            const handle: borrow<DocStruct | null> = local ? handleOf(home, row.result, false) : null;
            const call = new CallForm("", handle === null ? "" : handle.name, identity.name === "std");
            const overloads = scalarCast(home.path, row.signature, identity.version)
                ? scalarCasts()
                : scalarKeep(home.path, row.signature, identity.version)
                  ? scalarKeeps()
                  : overloadsOf(row, call);
            if (is<Omission>(overloads)) {
                if (converts) {
                    continue;
                }
                const first = functionId(specifier, row.signature, "omitted");
                const number: uint32 = omitted.containsKey(first) ? omitted[first] + 1 : 1;
                omitted.set(first, number);
                const id = number === 1 ? first : `${first}#${number}`;
                modules[specifier].omissions.push(
                    new DescribedOmission(
                        id,
                        freeName(name),
                        overloads.reason,
                        overloads.apart ? row.inputs.len() : null,
                    ),
                );
                continue;
            }
            if (declared) {
                continue;
            }
            if (handle !== null) {
                describeHandle(identity, home.path, handle, modules[home.path], reader);
            }
            for (const overload of overloads) {
                if (overload.converts() !== converts) {
                    continue;
                }
                if (!known.insert(overload.form)) {
                    continue;
                }
                const described = new DescribedFunction(home.path, row, overload, identity.version, false);
                reader.links.push(linked(described.id, home.path, row, "", overload));
                if (!modules[home.path].first.containsKey(name)) {
                    modules[home.path].first.set(name, described.id);
                }
                modules[home.path].functions.push(move(described));
            }
        }
    }
}

// §37. Match the documented calling convention. Only the checked declaration can grant a region.
function boundedMethod(row: DocFunction, payload: string): string {
    const generic = !payload.isEmpty();
    if (row.fixed || row.waits || row.inputs.len() === 0 || row.inputs[0].name !== "self" || row.result !== "") {
        return "";
    }
    const receiver = row.inputs[0].convention;
    if (receiver !== "imm" && receiver !== "ref") {
        return "";
    }
    if (generic && row.inputs.len() === 1 && row.parameters.len() === 0 && !row.raises) {
        return "notify";
    }
    if (row.inputs.len() !== 2 || !row.raises || !row.inputs[1].positional() || row.parameters.len() !== 1) {
        return "";
    }
    const parameter: borrow<DocParameter> = row.parameters[0];
    if (!parameter.inferred) {
        return "";
    }
    const value: borrow<DocInput> = row.inputs[1];
    if (
        !generic &&
        parameter.path === "/tsonic_runtime/task/Transfer" &&
        value.type === parameter.name &&
        value.convention === "var"
    ) {
        return "receiver";
    }
    if (
        !generic ||
        parameter.path !== "/std/builtin/bool/Bool" ||
        value.path !== "/tsonic_runtime/mutex/Guard" ||
        value.convention !== "mut"
    ) {
        return "";
    }
    const form = typeText(value.type);
    if (form === null || form.inputs.len() !== 3 || form.inputs[2].text() !== parameter.name) {
        return "";
    }
    const held = form.inputs[0].text();
    const origin = form.inputs[1].text();
    if (origin !== "Read" && origin !== "ImmUnsafeAnyOrigin") {
        return "";
    }
    return held === `Self.${payload}` || held === payload ? "exclusive" : "";
}

function boundedHandle(home: DocModule, row: DocStruct, module: mut<DescribedModule>, reader: mut<Reader>): boolean {
    if (!row.movable || !row.deinitable || row.parameters.len() > 1) {
        return false;
    }
    const generic = row.parameters.len() === 1;
    const payload = generic ? row.parameters[0].name : "";
    if (generic && (row.parameters[0].path !== "/std/traits/movable/Movable" || row.parameters[0].given)) {
        return false;
    }
    // Field rows have no identity path. A dependent field cannot establish a phantom parameter.
    if (generic) {
        for (const field of row.fields) {
            const type = typeText(field.type);
            if (type === null || type.inputs.len() !== 0 || type.name === payload || type.name.startsWith("Self.")) {
                return false;
            }
        }
    }
    let names = new Set<string>();
    let matched = false;
    for (const method of row.functions) {
        if (method.name.startsWith("_")) {
            continue;
        }
        const form = boundedMethod(method, payload);
        if (form === "" || !names.insert(method.name)) {
            return false;
        }
        if (form !== "notify") {
            matched = true;
        }
    }
    if (!matched) {
        return false;
    }
    let link = new HandleLink(home.path, row.name, null);
    link.phantom = generic;
    let item = new DescribedHandle(link);
    for (const method of row.functions) {
        if (method.name.startsWith("_")) {
            continue;
        }
        const form = boundedMethod(method, payload);
        const text =
            form === "receiver"
                ? "(job: owned<() => void>): void"
                : form === "exclusive"
                  ? "(g: mut<Guard<T>>): void"
                  : "(): void";
        const overload = new Overload(text, form, [], [], false);
        let described = new DescribedFunction(`${home.path}.${row.name}`, method, overload, "", true);
        described.boundary = form;
        let native = linked(described.id, home.path, method, row.name, overload);
        native.boundary = form;
        for (const input of method.inputs) {
            native.conversions.push("");
        }
        native.conversions.push("");
        reader.links.push(move(native));
        item.methods.push(move(described));
    }
    reader.handles.push(link);
    module.first.set(row.name, link.id);
    module.handles.set(row.name, move(item));
    return true;
}

function boundedFunction(
    home: DocModule,
    row: DocFunction,
    module: mut<DescribedModule>,
    reader: mut<Reader>,
): boolean {
    if (!row.raises || row.waits || row.parameters.len() === 0 || row.inputs.len() === 0) {
        return false;
    }
    for (const parameter of row.parameters) {
        if (!parameter.inferred || parameter.given) {
            return false;
        }
    }
    for (const input of row.inputs) {
        if (!input.positional()) {
            return false;
        }
    }
    const trait = row.parameters[0].callback;
    const fresh = home.tokens.containsKey(trait);
    const first: borrow<DocInput> = row.inputs[0];
    let text: string;
    let owner: string;
    if (fresh) {
        if (
            row.parameters.len() !== 1 ||
            row.inputs.len() !== 1 ||
            row.result !== "" ||
            first.convention !== "imm" ||
            first.type !== row.parameters[0].name
        ) {
            return false;
        }
        owner = home.tokens[trait];
        text = `(body: (s: ${freeName(owner)}) => void): void`;
    } else {
        if (
            row.parameters.len() !== 2 ||
            row.inputs.len() !== 1 ||
            first.path !== "/tsonic_runtime/mutex/Mutex" ||
            first.convention !== "ref" ||
            row.parameters[0].path !== "/std/traits/movable/Movable" ||
            row.parameters[1].path !== "/std/builtin/bool/Bool"
        ) {
            return false;
        }
        const payload = row.parameters[0].name;
        const mutex = typeText(first.type);
        if (
            mutex === null ||
            mutex.inputs.len() !== 2 ||
            mutex.inputs[0].text() !== payload ||
            mutex.inputs[1].text() !== row.parameters[1].name
        ) {
            return false;
        }
        const result = typeText(row.result);
        if (result === null || result.inputs.len() !== 1 || result.inputs[0].text() !== payload) {
            return false;
        }
        if (row.resultPath !== `/${home.declared.split(".").join("/")}/${result.name}`) {
            return false;
        }
        owner = result.name;
        text = `<T>(mutex: Mutex<T>): ${freeName(owner)}<T>`;
    }
    if (!module.handles.containsKey(owner)) {
        for (const entry of home.structs) {
            if (entry.name === owner && !boundedHandle(home, entry, module, reader)) {
                return false;
            }
        }
    }
    if (!module.handles.containsKey(owner) || module.handles[owner].link.phantom === fresh) {
        return false;
    }
    const form = fresh ? "fresh" : "mutex";
    const overload = new Overload(text, form, [], [], false);
    let described = new DescribedFunction(home.path, row, overload, "", false);
    described.boundary = form;
    let link = new NativeLink(described.id, home.path, "", row);
    link.boundary = form;
    link.conversions.push("");
    link.conversions.push("");
    if (fresh) {
        link.callbacks.push(new CallbackLink(0, home.path, row.parameters[0].bound));
    }
    reader.links.push(move(link));
    module.first.set(row.name, described.id);
    module.functions.push(move(described));
    return true;
}

// A typed address in a source binding keeps the nominal role of the installed
// pointer. Mojo narrows a mutable argument to a read-only origin implicitly.
function wordType(text: string, path: string, result: boolean): string | null {
    if (has(wholeNumbers, text) && path === `/std/simd/#${text.toLowercase()}`) {
        return text.toLowercase();
    }
    if (path !== "/std/memory/pointer/Pointer") {
        return null;
    }
    const type = typeText(text);
    if (type === null || type.name !== "Pointer" || type.inputs.len() !== 2) {
        return null;
    }
    const element = type.inputs[0].text();
    const origin = type.inputs[1].text();
    if (!has(wholeNumbers, element)) {
        return null;
    }
    if (origin !== "MutUntrackedOrigin" && (result || origin !== "ImmUntrackedOrigin")) {
        return null;
    }
    return `Pointer<${element.toLowercase()}>`;
}

function sourceWords(row: DocFunction): Overload | null {
    if (row.waits || row.signature.contains(" where ")) {
        return null;
    }
    if (row.parameters.len() > 0) {
        if (
            row.parameters.len() !== 1 ||
            row.inputs.len() !== 0 ||
            row.result !== "UInt64" ||
            row.resultPath !== "/std/simd/#uint64"
        ) {
            return null;
        }
        const parameter: borrow<DocParameter> = row.parameters[0];
        if (parameter.inferred || parameter.given || parameter.path !== "/std/traits/anytype/AnyType") {
            return null;
        }
        return new Overload("<T extends Plain>(): uint64", "layout", [""], [], false);
    }
    const result = row.result.isEmpty() ? "void" : wordType(row.result, row.resultPath, true);
    if (result === null) {
        return null;
    }
    let address = result.startsWith("Pointer<");
    let inputs: string[] = [];
    let conversions: string[] = [];
    for (const input of row.inputs) {
        if (!input.positional() || input.convention !== "imm") {
            return null;
        }
        const type = wordType(input.type, input.path, false);
        if (type === null) {
            return null;
        }
        if (type.startsWith("Pointer<")) {
            address = true;
        }
        inputs.push(`${freeName(input.name)}: ${type}`);
        conversions.push("");
    }
    if (!address) {
        return null;
    }
    conversions.push("");
    return new Overload(`(${inputs.join(", ")}): ${result}`, "address", move(conversions), [], false);
}

function sourceFunction(home: DocModule, row: DocFunction, module: mut<DescribedModule>, reader: mut<Reader>): boolean {
    const form = sourceWords(row);
    if (form === null) {
        return boundedFunction(home, row, module, reader);
    }
    let item = new DescribedFunction(home.path, row, form, "", false);
    item.boundary = form.form;
    let link = linked(item.id, home.path, row, "", form);
    if (form.form === "address") {
        module.addresses = true;
    } else {
        link.boundary = form.form;
    }
    module.first.set(row.name, item.id);
    module.functions.push(move(item));
    reader.links.push(move(link));
    return true;
}

function sourceStructure(home: DocModule, row: DocStruct, module: mut<DescribedModule>, reader: mut<Reader>): boolean {
    const shape = sourceHandle(row);
    if (shape === null) {
        return false;
    }
    const link = new HandleLink(home.path, row.name, null);
    let item = new DescribedHandle(link);
    item.source = shape;
    const path = `${home.path}.${row.name}`;
    for (const method of row.functions) {
        if (method.name.startsWith("_") && method.name !== "__init__") {
            continue;
        }
        const form = sourceMember(row, shape, method);
        if (is<Omission>(form)) {
            const id = functionId(path, method.signature, `omitted${item.omissions.len()}`);
            const name = method.name === "__init__" ? "constructor" : freeName(method.name);
            item.omissions.push(new DescribedOmission(id, name, form.reason, null));
            continue;
        }
        let described = new DescribedFunction(path, method, form, "", true);
        reader.links.push(linked(described.id, home.path, method, row.name, form));
        item.methods.push(move(described));
    }
    reader.handles.push(link);
    module.first.set(row.name, link.id);
    module.handles.set(row.name, move(item));
    return true;
}

function sourceDeclaration(home: DocModule, name: string, module: mut<DescribedModule>, reader: mut<Reader>): boolean {
    if (name.isEmpty() || name.startsWith("_")) {
        return false;
    }
    if (module.first.containsKey(name)) {
        return true;
    }
    let matches: uint32 = 0;
    for (const row of home.structs) {
        if (row.name === name) {
            matches += 1;
        }
    }
    for (const row of home.functions) {
        if (row.name === name) {
            matches += 1;
        }
    }
    if (matches !== 1) {
        return false;
    }
    for (const row of home.structs) {
        if (row.name === name) {
            return boundedHandle(home, row, module, reader) || sourceStructure(home, row, module, reader);
        }
    }
    for (const row of home.functions) {
        if (row.name === name) {
            return sourceFunction(home, row, module, reader);
        }
    }
    return false;
}
