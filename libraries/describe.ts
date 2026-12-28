// The description of the names that a program imports from Mojo packages, and what is left out with its reason.
// Not here: the calls of the shared command (`command/describe`), what one overload is in Tsonic (`overloads`).
// Design: LLD 06 sections 4 to 6 and 14.
import { dirname } from "node:path";
import { DocFunction, DocModule, DocStruct, documentOf } from "./document";
import { find, Installation } from "./find";
import { Omission } from "./forms";
import { freeName, functionId, modulePath } from "./homes";
import { Before, NativeLink, Requirement } from "./links";
import { CallForm, Overload, overloadsOf, scalarCasts } from "./overloads";
import { needsNothing, pinned, scalarCast } from "./standard";
import { contentOf, runtime, searched } from "./tool";

// A function: its text in Tsonic, whether it can fail, which inputs it changes, and what a program has to acknowledge, or `null`.
export class Resolved implements ImplicitlyCopyable {
    readonly id: string;
    readonly numeric: string | null;

    constructor(id: string, numeric: string | null) {
        this.id = id;
        this.numeric = numeric;
    }
}

export class DescribedFunction {
    readonly id: string;
    readonly name: string;
    readonly native: string;
    readonly text: string;
    readonly fails: boolean;
    readonly changes: boolean[];
    readonly condition: string | null;
    // §17. Match the checked declaration to the same projected overload.
    readonly form: string;
    readonly result: string;
    readonly converts: boolean;
    readonly resultKind: boolean;
    readonly numeric: string | null;
    ambiguous: boolean;

    constructor(home: string, row: DocFunction, overload: Overload, version: string, method: boolean) {
        this.id = functionId(home, row.signature, overload.form);
        this.form = overload.form;
        this.result = overload.result;
        this.converts = overload.converts();
        this.resultKind = overload.resultKind;
        this.numeric = overload.numeric ? functionId(home, row.signature, overload.conversions.join(",")) : null;
        this.ambiguous = false;
        this.name = freeName(row.name);
        this.native = `${home}.${row.name}`;
        const prefix = !method ? "export declare function " : row.fixed ? "static " : "";
        this.text = `${prefix}${this.name}${overload.text};`;
        this.fails = row.raises;
        let changes: boolean[] = [];
        for (const change of overload.changes) changes.add(change);
        this.changes = move(changes);
        this.condition = overload.resultKind || needsNothing(home, row.signature, version) ? null : condition(home, row, version);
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

export class HandleLink implements ImplicitlyCopyable {
    readonly id: string;
    readonly module: string;
    readonly name: string;

    constructor(module: string, name: string) {
        this.id = `${module}#type#${name}`;
        this.module = module;
        this.name = name;
    }
}

export class DescribedHandle {
    readonly link: HandleLink;
    readonly name: string;
    methods: DescribedFunction[];
    omissions: DescribedOmission[];

    constructor(link: HandleLink) {
        this.link = link;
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
    omissions: DescribedOmission[];

    constructor(instance: string, module: string, identity: PackageIdentity, source: string) {
        this.specifier = source.isEmpty ? module : source;
        this.instance = instance;
        this.module = module;
        this.identity = identity;
        this.first = new Map<string, string>();
        this.passed = new Map<string, string>();
        this.handles = new Map<string, DescribedHandle>();
        this.functions = [];
        this.omissions = [];
    }
}

// Why a name of a module means nothing.
export class NotFound {
    readonly reason: string;

    constructor(reason: string) { this.reason = reason; }
}

// The identity of a package in the manifest.
export class PackageIdentity implements ImplicitlyCopyable {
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
    readonly modules: DocModule[];

    constructor(identity: PackageIdentity, modules: owned<DocModule[]>) {
        this.identity = identity;
        this.modules = move(modules);
    }

    // The positions of the modules in which a name of `specifier` can stand: the module itself, or those directly inside.
    homes(specifier: string, name: string): uint32[] {
        let result: uint32[] = [];
        for (let position: uint32 = 0; position < this.modules.count; position += 1) {
            const path = this.modules[position].path;
            if (path !== specifier && !inside(path, specifier)) continue;
            if (handleOf(this.modules[position], name, true) !== null) {
                if (path === specifier) return [position];
                result.add(position);
                continue;
            }
            for (const row of this.modules[position].functions) {
                if (row.name !== name) continue;
                if (path === specifier) return [position];
                result.add(position);
                break;
            }
        }
        return move(result);
    }

    // Whether the package has a module or a folder with this name.
    has(specifier: string): boolean {
        for (const module of this.modules) if (module.path === specifier || module.path.startsWith(`${specifier}.`)) return true;
        return false;
    }

    structed(specifier: string, name: string): boolean {
        for (const module of this.modules) {
            if (module.path !== specifier && !inside(module.path, specifier)) continue;
            for (const row of module.structs) if (row.name === name) return true;
        }
        return false;
    }
}

function inside(path: string, folder: string): boolean {
    return path.startsWith(`${folder}.`) && path.split(".").count === folder.split(".").count + 1;
}

function condition(module: string, row: DocFunction, version: string): string {
    const text = row.text.split("\r\n").join(" ").split("\r").join(" ").split("\n").join(" ").trim();
    const documented = text === "" ? "" : ` Its documentation says: "${text}"`;
    const end = row.signature.split("def ").join(`${module}.`);
    const suffix = version === "" ? "" : `, ${version}`;
    return `${end}${suffix}: Mojo does not state whether this call is safe.${documented} By unsafe you state for these inputs that the call uses `
        + "only memory that it may use, that the library keeps no input after it has returned, and that its result can be released at any later time.";
}

// §2.1. A checked source tree keeps its Mojo directory layout in the build.
export class SourceRoot implements ImplicitlyCopyable {
    readonly path: string;
    readonly name: string;

    constructor(path: string, number: uint32) {
        this.path = path;
        this.name = `tsonic_sources.p${number}`;
    }
}

export class Reader {
    roots: Map<string, SourceRoot>;
    // Preserve each path as read. The shared writer owns the ordered set.
    inputs: string[];
    // The links of everything that was described.
    links: NativeLink[];
    handles: HandleLink[];
    packages: PackageIdentity[];

    constructor() {
        this.roots = new Map<string, SourceRoot>();
        this.inputs = [];
        this.links = [];
        this.handles = [];
        this.packages = [];
    }
}

// The ordinary imports and the written module declarations share the
// same installed documents until the declaration check is finished.
export class Descriptions {
    private folder: string;
    private folders: string[];
    private libraries: Map<string, Library | NotFound>;
    readonly installation: Installation;
    modules: Map<string, DescribedModule>;

    constructor(folder: string, inputs: mut<string[]>) {
        this.folder = folder;
        this.installation = new Installation(folder, inputs);
        this.folders = searched(folder);
        this.libraries = new Map<string, Library | NotFound>();
        this.modules = new Map<string, DescribedModule>();
    }

    read(this: mut<Descriptions>, specifier: string, names: string[], reader: mut<Reader>): string | NotFound {
        const found = find(specifier, this.folders);
        if (found === null) return new NotFound(this.folders.count === 0 ? "There is no environment of pixi here." : `No package in ${this.folders.join(", ")} has this name.`);
        if (!this.libraries.has(found.path)) {
            reader.inputs.add(found.path);
            const own = found.name === "std" ? pinned : this.installation.version(found.name);
            try {
                const identity = new PackageIdentity(found.name, own, contentOf(found.path));
                this.libraries.set(found.path, new Library(identity, documentOf(this.folder, found.path, "", false, "")));
                reader.packages.add(identity);
            } catch (error) {
                this.libraries.set(found.path, new NotFound(`Mojo cannot read ${found.path}. ${error.message}`));
            }
        }
        const library: borrow<Library | NotFound> = this.libraries[found.path];
        if (is<NotFound>(library)) return new NotFound(library.reason);
        if (!library.has(specifier)) return new NotFound(`The package ${found.path} has no module ${specifier}.`);
        const id = library.identity;
        const instance = id.version === "" ? id.name : `${id.name}@${id.version}`;
        if (!this.modules.has(specifier)) this.modules.set(specifier, new DescribedModule(instance, specifier, id, ""));
        for (const name of names) describe(library, specifier, name, this.modules, reader);
        return instance;
    }

    // The shared command resolved this exact path and checked its root.
    // A file has one module, with the same declarations as an installed one.
    source(this: mut<Descriptions>, owner: string, specifier: string, path: string,
        names: string[], reader: mut<Reader>): string | NotFound {
        let root = path;
        for (const part of specifier.split("/")) if (part !== ".") root = dirname(root);
        if (!reader.roots.has(owner)) {
            const index = reader.roots.count;
            reader.roots.set(owner, new SourceRoot(root, index));
        }
        const home = reader.roots[owner];
        if (home.path !== root) return new NotFound(`Two source roots for ${owner}`);
        const end = specifier.findLast(".mojo");
        if (end === null) return new NotFound(`Missing Mojo suffix on ${specifier}`);
        let module = home.name;
        const relative = specifier.slice(specifier.start, end);
        for (const part of relative.split("/")) {
            if (part === ".") continue;
            if (part.isEmpty || part.contains(".") || part.contains("`")) return new NotFound(`Invalid Mojo module component in ${specifier}`);
            module = modulePath(module, part);
        }
        if (this.modules.has(module)) return new NotFound(`${specifier} and ${this.modules[module].specifier} name the same Mojo module`);
        reader.inputs.add(path);
        const instance = `file@${owner}`;
        try {
            const identity = new PackageIdentity(instance, "", contentOf(path));
            const file = documentOf(this.folder, path, runtime(), false, module);
            if (file.count !== 1) return new NotFound(`Mojo did not describe ${specifier} as a module`);
            const library = new Library(identity, move(file));
            this.modules.set(module, new DescribedModule(instance, module, identity, specifier));
            for (const name of names) describe(library, module, name, this.modules, reader);
            return instance;
        } catch (error) {
            return new NotFound(`Mojo cannot read ${specifier}. ${error.message}`);
        }
    }

    // §17. The public name can forward a whole group. Use the id of
    // its first declaration to find that group's defining module.
    match(this: mut<Descriptions>, specifier: string, name: string, form: string,
        result: string, fails: boolean, reader: mut<Reader>): Resolved | NotFound {
        if (name.isEmpty || name.startsWith("_") || specifier.isEmpty) return new NotFound("private or empty name");
        for (const part of specifier.split(".")) {
            if (part.isEmpty || part.contains("/") || part.contains("\\")) return new NotFound("invalid module name");
        }
        const found = this.read(specifier, [name], reader);
        if (is<NotFound>(found)) return move(found);
        const group: borrow<DescribedModule> = this.modules[specifier];
        const key = freeName(name);
        for (const omission of group.omissions) {
            if (omission.name === key && omission.apart === null) return new NotFound(omission.reason);
        }
        const first = group.passed.get(key) ?? group.first.get(name);
        if (first === null) return new NotFound("no public function with this name");
        for (const entry of this.modules) {
            const home: borrow<DescribedModule> = entry.value;
            const head = home.first.get(name);
            if (head === null || head !== first) continue;
            for (const item of home.functions) {
                if (item.native !== `${home.module}.${name}` || item.form !== form) continue;
                if (item.ambiguous) return new NotFound("several callable overloads have these input types");
                const handle = home.handles.get(item.result);
                const actual = handle === null ? item.result : handle.link.id;
                if (actual !== result) return new NotFound(`the selected result is ${actual}, not ${result}`);
                if (item.fails && !fails) return new NotFound("the function raises and the rules promise no failure");
                return new Resolved(item.id, item.numeric);
            }
        }
        return new NotFound(`no overload accepts (${form}) with these access modes`);
    }

}

function describe(library: Library, specifier: string, name: string, modules: mut<Map<string, DescribedModule>>, reader: mut<Reader>): void {
    const homes = library.homes(specifier, name);
    if (homes.count !== 1) {
        if (homes.count > 1) modules[specifier].omissions.add(new DescribedOmission(`${specifier}#${name}`, name, "several modules of the package have it", null));
        else if (library.structed(specifier, name)) modules[specifier].omissions.add(new DescribedOmission(`${specifier}#${name}`, name, "it is a struct. A class in a native file can use it", null));
        return;
    }
    const home: borrow<DocModule> = library.modules[homes[0]];
    if (!modules.has(home.path)) {
        const instance = modules[specifier].instance;
        modules.set(home.path, new DescribedModule(instance, home.path, library.identity, ""));
    }
    const forward = home.path !== specifier;
    const handle: borrow<DocStruct | null> = handleOf(home, name, true);
    if (handle !== null) describeHandle(library.identity, home.path, handle, modules[home.path], reader);
    else describeFunctions(specifier, home, name, modules, reader);
    if (forward && modules[home.path].first.has(name)) {
        const first = modules[home.path].first[name];
        modules[specifier].passed.set(freeName(name), first);
    }
}

// Only a unique documented type can establish the identity of a result.
function valueHandle(row: DocStruct): boolean {
    return row.fields.count === 0 && row.parameters.count === 0 && row.movable && row.deinitable;
}

// §18. Static use neither creates an instance nor makes its fields public.
function query(method: DocFunction): boolean {
    return method.fixed && method.inputs.count === 0 && method.parameters.count === 0 && !method.name.startsWith("_");
}

function staticOwner(row: DocStruct): boolean {
    for (const parameter of row.parameters) if (!parameter.given) return false;
    for (const method of row.functions) if (query(method)) return true;
    return false;
}

function handleOf(home: DocModule, name: string, methods: boolean): borrow<DocStruct | null, home> {
    if (name.isEmpty || name.startsWith("_")) return null;
    for (const row of home.functions) if (row.name === name) return null;
    let found: uint32 | null = null;
    for (let i: uint32 = 0; i < home.structs.count; i += 1) {
        const row: borrow<DocStruct> = home.structs[i];
        if (row.name !== name) continue;
        if (found !== null || (!valueHandle(row) && !(methods && staticOwner(row)))) return null;
        found = i;
    }
    if (found === null) return null;
    return home.structs[found];
}

function linked(id: string, module: string, row: DocFunction, owner: string, overload: Overload): NativeLink {
    let link = new NativeLink(id, module, owner, row, new Before(0, false, ""));
    if (overload.resultKind) link.required.add(new Requirement(row.inputs.count, [], "DType", 0));
    for (const conversion of overload.conversions) link.conversions.add(conversion);
    return move(link);
}

function describeHandle(identity: PackageIdentity, home: string, row: DocStruct, module: mut<DescribedModule>, reader: mut<Reader>): void {
    if (module.handles.has(row.name)) return;
    const link = new HandleLink(home, row.name);
    const path = `${home}.${row.name}`;
    let item = new DescribedHandle(link);
    let known = new Set<string>();
    let repeated = new Set<string>();
    let queries = new Set<string>();
    for (const method of row.functions) {
        if (query(method) && !queries.add(method.name)) repeated.add(method.name);
    }
    for (const method of row.functions) {
        if (method.name.startsWith("_")) continue;
        if (method.fixed) {
            if (!query(method)) continue;
            if (repeated.has(method.name)) {
                const id = functionId(path, method.signature, `omitted${item.omissions.count}`);
                item.omissions.add(new DescribedOmission(id, freeName(method.name), "several static methods have these inputs", null));
                continue;
            }
        } else if (!valueHandle(row) || method.inputs.count === 0 || method.inputs[0].name !== "self") continue;
        const call = new CallForm(row.name, "", identity.name === "std");
        const overloads = overloadsOf(method, call);
        if (is<Omission>(overloads)) {
            const id = functionId(path, method.signature, `omitted${item.omissions.count}`);
            item.omissions.add(new DescribedOmission(id, freeName(method.name), overloads.reason, overloads.apart && !method.fixed ? method.inputs.count - 1 : null));
            continue;
        }
        for (const overload of overloads) {
            if (!known.add(`${method.name}#${overload.form}`)) continue;
            const described = new DescribedFunction(path, method, overload, identity.version, true);
            reader.links.add(linked(described.id, home, method, row.name, overload));
            item.methods.add(move(described));
        }
    }
    reader.handles.add(link);
    module.first.set(row.name, link.id);
    module.handles.set(row.name, move(item));
}

function describeFunctions(specifier: string, home: DocModule, name: string, modules: mut<Map<string, DescribedModule>>, reader: mut<Reader>): void {
    const identity = modules[home.path].identity;
    const declared = modules[home.path].first.has(name);
    // By the types of the inputs: the row that is described. One without a conversion comes first.
    let known = new Map<string, uint32>();
    let omitted = new Map<string, uint32>();
    for (const converts of [false, true]) {
        for (const row of home.functions) {
            if (row.name !== name) continue;
            const local = row.resultPath === `/${home.declared.split(".").join("/")}/${row.result}`;
            const handle: borrow<DocStruct | null> = local ? handleOf(home, row.result, false) : null;
            const call = new CallForm("", handle === null ? "" : handle.name, identity.name === "std");
            const overloads = scalarCast(home.path, row.signature, identity.version) ? scalarCasts() : overloadsOf(row, call);
            if (is<Omission>(overloads)) {
                if (converts) continue;
                const first = functionId(specifier, row.signature, "omitted");
                const number: uint32 = omitted.has(first) ? omitted[first] + 1 : 1;
                omitted.set(first, number);
                const id = number === 1 ? first : `${first}#${number}`;
                modules[specifier].omissions.add(new DescribedOmission(id, freeName(name), overloads.reason, overloads.apart ? row.inputs.count : null));
                continue;
            }
            if (declared) continue;
            if (handle !== null) describeHandle(identity, home.path, handle, modules[home.path], reader);
            for (const overload of overloads) {
                if (overload.converts() !== converts) continue;
                if (known.has(overload.form)) {
                    const position = known[overload.form];
                    if (modules[home.path].functions[position].converts === converts) {
                        modules[home.path].functions[position].ambiguous = true;
                    }
                    continue;
                }
                known.set(overload.form, modules[home.path].functions.count);
                const described = new DescribedFunction(home.path, row, overload, identity.version, false);
                reader.links.add(linked(described.id, home.path, row, "", overload));
                if (!modules[home.path].first.has(name)) modules[home.path].first.set(name, described.id);
                modules[home.path].functions.add(move(described));
            }
        }
    }
}
