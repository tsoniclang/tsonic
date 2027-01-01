import type { TypeNames } from "@program/types/public-names";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] An inline product application and its CLR declaration. Positions are the nominal declaration's type parameters, never the actual type ids. */
export class Product {
    /** [lld] Native layout refinement can split an enclosing family when a field has different selected declarations. */
    /** [lld] Only the inline owners that close a load cycle store this application in its closed scalar form. */
    storedIn: Set<uint32>;
    storageName: string;
    storageHome: uint32 | null;
    primary: uint32;
    /** [lld] Positions constant in this final family. Their types and any item policies are concrete throughout the declaration. */
    fixed: Set<uint32>;
    /** [lld] Each nominal origin in an open field or member records the exact corresponding closed application. */
    links: Map<uint32, TypeId>;
    readonly owner: uint32;
    stem: string;
    names: string[];
    actuals: string[];
    /** [lld] The arguments of this closed application in the order of its parameters. */
    readonly sources: TypeId[];
    policies: Set<uint32>;
    /** [lld] Preserve the positional binder of a dynamic block field and its selected item policy. */
    slot(program: Program, type: TypeId): uint32 | null {
        design();
    }
    /** [lld] Use one constrained policy per distinct array element binder, ordered after the value binders. */
    parameters(declaration: boolean): string {
        design();
    }
    constraints(): string {
        design();
    }
    constructor(primary: uint32, owner: uint32, sources: owned<TypeId[]>) {
        design();
    }
    /** [lld] Spell the open self only for the same nominal declaration and an exact ordered correspondence of its type parameter slots. */
    /** [lld] Match nominal constructors and their arguments recursively. Repeated occurrences must select the same closed type. */
    connect(this: mut<Product>, program: Program, definitions: Definitions, open: TypeId, closed: TypeId): boolean {
        design();
    }
    /** [lld] An already expressible occurrence, including the open receiver, needs no edge. Otherwise match the nominal occurrence to the exact selected result or binding type. */
    member(
        this: mut<Product>,
        program: Program,
        definitions: Definitions,
        open: TypeId | null,
        closed: TypeId,
    ): boolean {
        design();
    }
    /** [lld] Transfer the policy requirements of a nested family through this occurrence. An open policy needs a direct positional supplier. */
    inherit(this: mut<Product>, program: Program, definitions: Definitions, open: TypeId, slots: uint32[]): boolean {
        design();
    }
    /** [lld] Render each dependent nominal with the family's stem, with argument order taken from its own occurrence. */
    applied(
        program: Program,
        definitions: Definitions,
        open: TypeId | null,
        families: Map<uint32, Product>,
    ): string | null {
        design();
    }
    parameter(program: Program, definitions: Definitions, open: TypeId | null): string | null {
        design();
    }
}

/** [lld] One compatible surface of selected constructors and instance methods. Key members by declaration origin within a nominal owner. Extra method demand adds a declaration. A different selected group for the same member splits the surface. */
export class Members {
    /** [lld] Compare the shared release class for every nominal argument before joining the member signatures. */
    readonly releases: string;
    constructorGroup: string;
    methods: Map<uint32, string>;
    constructor(releases: string) {
        design();
    }
    join(this: mut<Members>, next: Members): boolean {
        design();
    }
}

/** [lld] Close policy demand and unavailable dependencies transitively. Agree on one ordered set per family before allocating names. */
export function linkPolicies(
    program: Program,
    definitions: Definitions,
    families: mut<Map<uint32, Product>>,
    owners: uint32[],
): void {
    design();
}

/** [lld] Mark a parameter fixed only when every application of this refined layout has the representative's type identity at that position. */
export function fixArguments(families: mut<Map<uint32, Product>>): void {
    design();
}

/** [lld] Use the shared application name when distinct. For a reserved name or a homonym, try its file and containing directories from nearest to farthest, leaving authored names free even when their declarations come later. Return the last choice to the common allocator on a remaining tie. */
/** [lld] Assign a distinct storage name in the argument module from the visible application alias or the nominal stems. */
export function nameStored(
    program: Program,
    naming: TypeNames,
    products: mut<Map<uint32, Product>>,
    used: mut<Set<string>>,
    style: boolean,
): void {
    design();
}

export function qualifiedProduct(
    naming: TypeNames,
    type: TypeId,
    stems: Set<string>,
    used: Set<string>,
    style: boolean,
): string {
    design();
}

/** [lld] Reserve generated siblings and nested layout types. Resolve method collisions inside their actual owner. */
export function reservedProduct(name: string): boolean {
    design();
}

/** [lld] Allocate one product identifier after the reserved names of its declaration space. */
export function productName(name: string, taken: mut<Set<string>>): string {
    design();
}
