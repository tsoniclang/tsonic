import { design } from "../design.js";
import { type Applied } from "../tree/applied.js";
import { Imports } from "../tree/names.js";
import { ExecutorInputs } from "./runtime/executor.js";
import { type Struct } from "../tree/item.js";
import type { Type } from "../tree/type.js";
import type { Tree, RootCalls, SourceFiles } from "../tree/tree.js";
import type { Routine } from "../tree/routine.js";

export class Symbols {
    executor: ExecutorInputs;
    readonly root: RootCalls | null;
    readonly runtime: boolean;
    /** [lld] One internal decision for debugger mappings and runtime fault origins. Default off. */
    readonly locations: boolean;
    /** [lld] From the folder of a generated file to the folder of the project. Only `#line` uses it. Empty without sources on disk. */
    sourceRoot: string;
    readonly hidden: Set<string>;
    instanceNames: Map<uint32, Set<string>>;
    scope: Set<string>;
    constructed: Set<uint32>;
    /** [lld] Physical cell fields by product and logical index. Preserve logical names for all paths and use the cell itself only for construction or a whole loan. */
    cellFields: Map<uint32, Set<uint32>>;
    /** [lld] A storage conversion, property, cell or indirect field cannot initialize a native alias through its getter. */
    indirectFields: Map<uint32, Set<uint32>>;
    readonly payloads: Map<uint32, string>;
    readonly tags: Map<uint32, string>;
    /** [lld] By destination then canonical tag, a factory name or the empty string for a legal implicit conversion. An overloaded call retains a concrete argument type. */
    constructorsByArm: Map<uint32, Map<uint32, string>>;
    overloaded: Set<uint32>;
    products: Map<uint32, uint32>;
    spellings: Map<uint32, string>;
    fields: Map<uint32, string[]>;
    bodies: Map<string, string[]>;
    implementations: Set<uint32>;
    readonly constructors: Set<uint32>;
    readonly holders: Map<uint32, string>;
    readonly members: Set<uint32>;
    /** [lld] Receiver signatures using a stable address, from the method declaration. A list clone delegate adapts its readonly seed to this formal. */
    readonly storedReceivers: Set<uint32>;
    /** [lld] Both stored loan destinations and direct byref receiver extensions use instance syntax. */
    readonly extensions: Set<uint32>;
    /** [lld] Index exactly the release implementations emitted for captured environments. */
    readonly environmentEnds: Set<uint32>;
    readonly methods: Map<uint32, string>;
    readonly modules: SourceFiles;
    readonly containers: Map<uint32, string>;
    active: uint32 | null;
    host: string;
    imports: Map<uint32, Imports>;
    /** [lld] Index a native routine by its selected method number for lexical printing. */
    rows: Map<uint32, uint32>;
    /** [lld] The active routine’s native loan spellings for captured owners. */
    backing: string[];
    patternLocal: string;
    cleanupFailure: string;
    taskFailure: string;
    received: string;
    lists: Map<uint32, string>;
    policies: Map<uint32, string>;
    slots: string[];
    defaults: string[];
    constants: Map<uint32, string>;
    /** [lld] Module declarations whose selected consumers require the actual location. */
    /** [lld] Concrete union names for which a body constructs the absent case. */
    absent: Set<uint32>;
    constantCells: Set<uint32>;
    constantOwners: Map<uint32, string>;
    supportImports: string;

    readonly applications: Map<uint32, Applied>;
    ends: Map<uint32, string[]>;

    /** [lld] Seed each member scope with its container, then resolve all uses against the same module and member names. */
    /** [lld] Index the receiver convention of every selected method even when a sibling supplies its declaration. */
    /** [lld] Classify the one receiver slot of each routine for constructors, methods, extension calls and their source naming scopes. A lexical routine keeps its own name. */
    constructor(
        tree: Tree,
        types: Struct[],
        runtime: boolean,
        modules: owned<SourceFiles>,
        applications: owned<Map<uint32, Applied>>,
    ) {
        design();
    }

    /** [lld] Resolve a payload by its selected tag using the field names recorded on the union declarations. Zero has no field. */
    /** [lld] Resolve the selected tag as a constant. Use global qualification outside an importing program scope. */
    tag(armIndex: uint32): string {
        design();
    }

    /** [lld] Emit the tag table once for the selected union layouts. Each initializer alone contains the numeric identity. */
    tagDeclarations(): string {
        design();
    }

    arm(armIndex: uint32): string {
        design();
    }

    /** [lld] Qualify a runtime name hidden by a visible declaration or local. */
    support(name: string): string {
        design();
    }

    /** [lld] Use the active file alias for a product and resolve runtime type uses in their actual scope. */
    spelling(type: string): string {
        design();
    }

    closed(id: uint32): string {
        design();
    }

    product(id: uint32): uint32 {
        design();
    }

    field(struct: uint32, index: uint32): string {
        design();
    }

    /** [lld] The declared member without following a cell to its payload. */
    physicalField(struct: uint32, index: uint32): string {
        design();
    }

    member(id: uint32 | null, index: uint32): string {
        design();
    }

    admission(): string {
        design();
    }

    /** [lld] Qualify static calls with the same module class that declares the method. Use the global namespace when a value hides the owner, including a type-only escaped owner. Receiver calls and lexical calls keep their native syntax. */
    /** [lld] Collect direct callees, static operation qualifiers, types of expressions, inputs and fields by file. Record all names made visible by static imports before resolving any call in the file. */
    /** [lld] Collect nested initializer types in both method expressions and constants before resolving imports and aliases. Keep separate import scopes for shared support and each source module. Collect static receivers, construction and cast types and the type arguments of projections. Resolve support imports by the declared names of all products, including a displaced key in the support namespace itself, with explicit aliases when a host or another declaration could capture the reference. */
    /** [lld] Register imports for both storage spellings at the physical fields and the applied type at the storage declaration. */
    collect(this: mut<Symbols>, tree: Tree, types: Struct[]): void {
        design();
    }

    /** [lld] Resolve the constant in the scope that actually owns its storage. */
    /** [lld] Resolve a type used as an expression against the active instance and imported methods too. */
    qualifier(type: string): string {
        design();
    }

    /** [lld] Resolve a declaration name. The consumer selects the cell or the stored value. */
    constant(id: uint32): string {
        design();
    }

    qualified(id: uint32): string {
        design();
    }

    applied(id: uint32): string {
        design();
    }

    structOf(id: uint32): string {
        design();
    }

    holder(id: uint32): string {
        design();
    }

    passed(id: uint32, args: string): string {
        design();
    }

    takesExecutor(id: uint32): boolean {
        design();
    }

    body(id: uint32): uint32 {
        design();
    }

    ownerOf(row: Applied | null): string {
        design();
    }

    given(row: Applied | null): string {
        design();
    }

    arguments(method: uint32, owner: string[], own: string[]): string {
        design();
    }

    method(id: uint32): string {
        design();
    }

    /** [lld] Seed the printer names from the complete routine reservation set, including delayed handler storage. Allocate catch names from that set so no generated local can shadow the pending fault. */
    /** [lld] Name required saves by suggestion and actual multiplicity in this function. Use the implicit parameter spelling of this routine, including when re-entering after a lexical declaration. */
    /** [lld] Keep a generated name only when unique in the declaration space. Apply C# spelling to shared alternatives in order. For synthetic names prefer an unescaped alternative before using a keyword. Keep authored names first. Number only after exhausting spellings. The initializer does not supply new candidates. Names for implicit copies come from the closed owner. Count caught error bindings as declarations before allocating the catch temporary. */
    /** [lld] Reserve fixed names first. Allocate the surviving declarations by native block, respecting enclosing scopes and permitting reuse in sibling branches. */
    /** [lld] Plan declaration spaces from the reachable native tree. Discard assembly blocks that contributed only a prefix. */
    /** [lld] Include declarations from the local module as well as imported types in the spelling map. The shared helper scope has no local products and imports their declared names. */
    enter(this: mut<Symbols>, row: Routine): void {
        design();
    }

    /** [lld] Omit the argument by default. Otherwise quote the selected path, line and column as one literal at the use. */
    site(row: Routine, index: uint32 | null): string {
        design();
    }
}

/** [lld] Include the comma only for a nonempty trailing site argument. */
export function siteArgument(site: string): string {
    design();
}

/** [lld] The representative uses an open type parameter only where the selected origin provides it. */
export function typeName(type: Type): string {
    design();
}

function environmentEnds(tree: Tree): Set<uint32> {
    design();
}

/** [lld] Reserve open routine definitions first by file and number of type parameters. Only then allocate names for closed specializations. */
function reserveDefinitions(
    tree: Tree,
    modules: SourceFiles,
    scopes: mut<Map<uint32, Set<string>>>,
    names: mut<Map<uint32, string>>,
): void {
    design();
}

/** [lld] Reserve the module class spelling inside that class before naming any members. */
function memberScopes(modules: SourceFiles): Map<uint32, Set<string>> {
    design();
}
