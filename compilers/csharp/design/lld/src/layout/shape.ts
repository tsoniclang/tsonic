import { design } from "../../design.js";
import type { Declarations } from "./platform.js";
import { type Carrier } from "@types/rows/carrier";
import type { Scalar } from "@types/domains/value";
import { Literal } from "../tree/expression.js";
import type { Selection } from "@program/targets/publication/select";
import { Shapes, ShapeTable } from "./size.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type Kind } from "@types/domains/domains";
import { Type } from "../tree/type.js";

export function scalarLiteral(value: Scalar): Literal | null {
    design();
}

export function plainType(kind: Kind): Type | null {
    design();
}

export function blockKind(kind: Kind): boolean {
    design();
}

export function nativeBlock(shapes: Shapes, type: TypeId): boolean {
    design();
}

/** [lld] For an eligible optional, resolve the closed payload first. Use its native nullable spelling and retain whether it is a reference. */
export function selectedPlain(shapes: Shapes, type: TypeId): Type | null {
    design();
}

/** [lld] Keep the unqualified stem of repeated products available for namespace-local declarations. Use qualifiedProduct for the distinct name used in support or when the declaring namespace already took the stem. */
/** [lld] Pick each named union home before its unnamed or optional carrier gets a private key. */
/** [lld] Retain a shared nominal family only for compatible placement, fields and selected member definitions. Resolve each paired element and policy only after allocating aggregate names. Partition candidates by constructor and method conventions, including each read union form. Non-uniform native storage and receiver sets stay concrete without splitting compatible siblings. */
/** [lld] Join native instance surfaces by selected declaration and shared group. Preserve constructor presence and reject conflicting selected method groups. A phantom actual can be any selectable value layout independent of field spelling. */
/** [lld] Refine the native product keys through shared field dependencies before naming. Keep a dependent nominal only with a representable family for every nested application. */
/** [lld] Keep the candidate with all its member type correspondences when selecting a representative. Only field and type argument edges enter the CLR load graph. Propagate nested policy positions before fixing constant arguments. */
// Assign policy names after product names. Reserve both nested spellings against product keys used as support aliases.
// Consider only class definitions for product applications, even when other kinds share layouts.
/** [lld] Reserve family names in their declaration scope before applying the closed names. Put anonymous layouts last so they cannot capture an authored stem. */
/** [lld] Form member and dependent layout groups before examining CLR load dependencies. Repartition all surviving uses after excluding applications that must remain closed. Retain a representative and its policies only while the family is genuinely shared. */
/** [lld] Reserve each cycle storage name once beside its argument row. Prefer a visible applicationAlias, otherwise combine the row and generic class stems. */
export function prepareShapes(
    program: Program,
    selected: Selection,
    owners: Map<uint32, string>,
    declarations: Declarations,
    styleNames: boolean,
): origins<ShapeTable, program | selected> {
    design();
}

/** [lld] Allocate end names against the final product keys and the previously named policies before closing any product using an element policy. */
function namePolicies(program: Program, selected: Selection, table: mut<ShapeTable>, used: Set<string>): void {
    design();
}

export function aggregateType(shapes: Shapes, type: TypeId): borrow<Type, shapes> {
    design();
}

export function wide(shapes: Shapes, id: TypeId): boolean {
    design();
}

/** [lld] The value of a vector: its lanes without a header, in place or behind an immutable range. The raw layout reads and writes it lane by lane. */
export function packedLanes(program: Program, id: TypeId): boolean {
    design();
}

export function handleValue(shapes: Shapes, id: TypeId): Type | null {
    design();
}

export function backedElement(program: Program, id: TypeId, type: Type): boolean {
    design();
}

/** [lld] The native type names Tsonic.Native.Owner and is a struct. */
export function structOwner(shapes: Shapes, type: TypeId): boolean {
    design();
}

/** [lld] Foreign for a class, ForeignValue over the CLR name of the struct for a struct owner. */
export function foreignType(shapes: Shapes, owner: TypeId): Type {
    design();
}

export function carrierValue(shapes: Shapes, row: Carrier): Type | null {
    design();
}

export function storage(shapes: Shapes, type: TypeId): boolean {
    design();
}

export function taskType(shapes: Shapes, type: TypeId): Type | null {
    design();
}

export function workType(shapes: Shapes, inner: TypeId, name: string): Type | null {
    design();
}

export function sequenceType(shapes: Shapes, type: TypeId): Type | null {
    design();
}

export function sequenceStorage(shapes: Shapes, type: TypeId, backing: boolean): Type | null {
    design();
}

export function armType(shapes: Shapes, arm: TypeId): Type {
    design();
}

export function movableOnly(shapes: Shapes, type: TypeId): boolean {
    design();
}

export function errorType(): Type {
    design();
}

/** [lld] Store the CLR object reference itself. Project the exact declaration at the native call. */
export function managedType(): Type {
    design();
}
