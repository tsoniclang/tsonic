// The description of the names that a program imports from Mojo packages, and what is left out with its reason.
// Not here: the calls of the shared command (`command/describe`), what one overload is in Tsonic (`overloads`).
// Design: LLD 06 sections 4 to 6.
import { DocFunction, DocModule, documentOf } from "./document";
import { find, Installation } from "./find";
import { Omission } from "./forms";
import { freeName, functionId } from "./homes";
import { Before, NativeLink } from "./links";
import { Overload, overloadsOf } from "./overloads";
import { needsNothing, pinned } from "./standard";
import { contentOf, searched } from "./tool";

// A function: its text in Tsonic, whether it can fail, which inputs it changes, and what a program has to acknowledge, or `null`.
export class DescribedFunction {
    readonly id: string;
    readonly name: string;
    readonly native: string;
    readonly text: string;
    readonly fails: boolean;
    readonly changes: boolean[];
    readonly condition: string | null;

    constructor(home: string, row: DocFunction, overload: Overload, version: string) {
        this.id = functionId(home, row.signature, overload.form);
        this.name = freeName(row.name);
        this.native = `${home}.${row.name}`;
        this.text = `export declare function ${this.name}${overload.text};`;
        this.fails = row.raises;
        let changes: boolean[] = [];
        for (const change of overload.changes) changes.add(change);
        this.changes = move(changes);
        this.condition = needsNothing(home, row.signature, version) ? null : condition(home, row, version);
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

// `instance` is the package with its version, and `content` changes with its files.
export class DescribedModule {
    readonly instance: string;
    readonly module: string;
    readonly content: string;
    functions: DescribedFunction[];
    omissions: DescribedOmission[];

    constructor(instance: string, module: string, content: string) {
        this.instance = instance;
        this.module = module;
        this.content = content;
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
    const documented = row.text.trim() === "" ? "" : ` Its documentation says: "${row.text.split("\n").join(" ").trim()}"`;
    const end = row.signature.split("def ").join(`${module}.`);
    return `${end}, ${version}: Mojo does not state whether this call is safe.${documented} By unsafe you state for these inputs that the call uses `
        + "only memory that it may use, that the library keeps no input after it has returned, and that its result can be released at any later time.";
}

export class Reader {
    // Preserve each path as read. The shared writer owns the ordered set.
    inputs: string[];
    // The links of everything that was described.
    links: NativeLink[];
    private libraries: Map<string, Library>;
    private described: Set<string>;

    constructor() {
        this.inputs = [];
        this.links = [];
        this.libraries = new Map<string, Library>();
        this.described = new Set<string>();
    }

    // Once per path, in the order the packages were read.
    packages(): PackageIdentity[] {
        let result: PackageIdentity[] = [];
        for (const entry of this.libraries) result.add(entry.value.identity);
        return move(result);
    }

    // The module that a program imports, with the names that it uses and that were not asked for before.
    read(this: mut<Reader>, folder: string, specifier: string, names: string[], installation: Installation): DescribedModule | NotFound {
        const folders = searched(folder);
        const found = find(specifier, folders);
        if (found === null) return new NotFound(folders.count === 0 ? "There is no environment of pixi here." : `No package in ${folders.join(", ")} has this name.`);
        if (!this.libraries.has(found.path)) {
            this.inputs.add(found.path);
            const own = found.name === "std" ? pinned : installation.version(found.name);
            try {
                const identity = new PackageIdentity(found.name, own, contentOf(found.path));
                this.libraries.set(found.path, new Library(identity, documentOf(folder, found.path, "")));
            } catch (error) {
                return new NotFound(`Mojo cannot read ${found.path}. ${error.message}`);
            }
        }
        const library: borrow<Library> = this.libraries[found.path];
        if (!library.has(specifier)) return new NotFound(`The package ${found.path} has no module ${specifier}.`);
        const id = library.identity;
        let module = new DescribedModule(id.version === "" ? id.name : `${id.name}@${id.version}`, specifier, id.content);
        for (const name of names) {
            if (this.described.add(`${specifier}#${name}`)) describe(library, specifier, name, module, this.links);
        }
        return move(module);
    }
}

// Everything that a name stands for.
function describe(library: Library, specifier: string, name: string, module: mut<DescribedModule>, links: mut<NativeLink[]>): void {
    const homes = library.homes(specifier, name);
    if (homes.count !== 1) {
        if (homes.count > 1) module.omissions.add(new DescribedOmission(`${specifier}#${name}`, name, "several modules of the package have it", null));
        else if (library.structed(specifier, name)) module.omissions.add(new DescribedOmission(`${specifier}#${name}`, name, "it is a struct. A class in a native file can use it", null));
        return;
    }
    const home: borrow<DocModule> = library.modules[homes[0]];
    // By the types of the inputs: the row that is described. One without a conversion comes first.
    let known = new Set<string>();
    let omitted = new Map<string, uint32>();
    for (const converts of [false, true]) {
        for (const row of home.functions) {
            if (row.name !== name) continue;
            const overloads = overloadsOf(row);
            if (is<Omission>(overloads)) {
                if (converts) continue;
                const first = functionId(home.path, row.signature, "omitted");
                const number: uint32 = omitted.has(first) ? omitted[first] + 1 : 1;
                omitted.set(first, number);
                const id = number === 1 ? first : `${first}#${number}`;
                module.omissions.add(new DescribedOmission(id, freeName(name), overloads.reason, overloads.apart ? row.inputs.count : null));
                continue;
            }
            for (const overload of overloads) {
                if (overload.converts() !== converts || !known.add(overload.form)) continue;
                const described = new DescribedFunction(home.path, row, overload, library.identity.version);
                let link = new NativeLink(described.id, home.path, "", row, new Before(0, false, ""));
                for (const conversion of overload.conversions) link.conversions.add(conversion);
                module.functions.add(move(described));
                links.add(move(link));
            }
        }
    }
}
