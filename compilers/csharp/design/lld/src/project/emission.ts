import type { Symbols } from "../printer/types.js";
import type { TypeNames } from "@program/types/public-names";
import type { Tree, SourceFiles } from "../tree/tree.js";
import type { Struct } from "../tree/item.js";
import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Adapter } from "../tree/binding.js";
import type { PublicType, Publication } from "../tree/publication.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Link } from "../selection/names.js";
import type { CSharpSelection } from "../selection/modules.js";
import type { CSharpOptions } from "../selection/options.js";
import { CSharpFile } from "./files.js";

export class Exported implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;
    readonly name: string;
    readonly method: string;
    readonly owner: string;
    readonly executor: string;
    readonly waits: boolean;
    readonly fails: boolean;
    constructor(item: Publication, owner: string) {
        design();
    }
}

export class CSharpProject {
    readonly bindings: Link[];
    adapters: Adapter[];
    types: PublicType[];
    exports: Exported[];
    files: CSharpFile[];
    runtime: string[];
    constructor(runtime: owned<string[]>, bindings: owned<Link[]>) {
        design();
    }
}

export class CSharpEmission {
    readonly project: CSharpProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<CSharpProject | null>, diagnostic: Refusal | null) {
        design();
    }
}

/** [lld] Use a single set of module owners for entry, exported calls, callbacks and definitions. Deliver source parts by logical path. Only unowned shapes and width or address helpers go into Layouts.cs. */
/** [lld] Resolve plain product names per source directory before choosing child namespaces and file hosts. Retain physical identity across files, populate every referencing scope with the declaration name, and distinguish conflicting imports by source or directory alias. A colliding function host uses Functions. */
export function emitProject(program: Program, options: CSharpOptions, selection: CSharpSelection): CSharpEmission {
    design();
}

/** [lld] Keep logical components while preventing absolute paths and directory traversal in generated paths. */
function safePath(path: string): string {
    design();
}

/** [lld] Collect reached files including type-only homes. Reserve directory namespaces, authored products and free host stems before allocating Functions names. Give the first free declaration in each namespace its unqualified stem. Disambiguate with the nearest parent word before numbering. Resolve class and type collisions in the declaring namespace, distinguish paths by source component and preserve the defining home of each type. Allocate module identifiers before escaping them for type positions. */
/** [lld] Assign an instance method emitted in the product declaration to the product file before planning any import. Extension and free calls remain in the declaring file. Register every product by its declaring namespace. A layout with no file exposes its type from Tsonic.Generated without acquiring an authored home or a host. */
/** [lld] Include the argument module of a closed storage declaration and register its name in that namespace for imports. */
function sourceFiles(
    tree: mut<Tree>,
    types: Struct[],
    naming: TypeNames,
    library: string,
    style: boolean,
): SourceFiles {
    design();
}

/** [lld] Use the shared component boundaries and apply one C# spelling per path segment. Preserve the synthetic project root. */
function sourcePath(path: string, style: boolean): string {
    design();
}

/** [lld] Resolve file-local product names at their actual use sites with Program.importName. Use a source word when a nested namespace hides the product. Reserve authored declarations before aliases. */
/** [lld] Imported namespaces also expose their static hosts. Resolve them against the outer runtime namespace. Use shared LocalSpelling.renamed before applying style to LocalSpelling.text. Keep closed argument words for unrenamed imports. */
/** [lld] Index importable declarations separately from child namespaces. A generated storage record has a module and a name but no source type to look up for an authored alias. For each file intersect all exposed type names with bindings of imported static members and protect every shadowed runtime name. Primitive strings use the keyword string even when an imported namespace declares Text. Preserve all source products, declarations and bindings in scope. When a runtime namespace qualifier remains necessary, reserve TsonicRuntime and disambiguate only a real conflict. */
function planImports(program: Program, symbols: mut<Symbols>, types: Struct[], style: boolean): void {
    design();
}

/** [lld] Prove array-backed ref returns for the completed native bodies before grouping signatures. Follow single-definition byref locals without rebindings. Close direct forwarding over already proven callees. Scope the inputs of those methods and require explicit receivers for the remaining receiver-borrowing signatures. */
function scopeReturns(tree: mut<Tree>): void {
    design();
}

/** [lld] Resolve a member whose spelling collides with the declaring type after the final namespace-local and generic names are known. Reserve the other members before selecting the Func suffix for its overload set. */
function memberNames(tree: mut<Tree>, modules: SourceFiles): void {
    design();
}
