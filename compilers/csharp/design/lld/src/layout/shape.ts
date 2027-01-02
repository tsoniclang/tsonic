import { design } from "../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { Scalar } from "@types/domains/value";
import { type TypeId } from "@types/rows/type-rows";
import { Literal } from "../tree/expression.js";
import { type Declarations } from "./platform.js";
import { Shapes, ShapeTable } from "./size.js";

export function scalarLiteral(value: Scalar): Literal | null {
    design();
}

/** [lld] Keep the unqualified stem of repeated products available for namespace-local declarations. Use qualifiedProduct for the distinct name used in support or when the declaring namespace already took the stem. */
/** [lld] Pick each named union home before its unnamed or optional carrier gets a private key. */
/** [lld] Retain a shared nominal family only for compatible placement, fields and selected member definitions. Resolve each paired element and policy only after allocating aggregate names. Partition candidates by constructor and method conventions, including each read union form. Non-uniform native storage and receiver sets stay concrete without splitting compatible siblings. */
/** [lld] Join native instance surfaces by selected declaration and shared group. Preserve constructor presence and reject conflicting selected method groups. A phantom actual can be any selectable value layout independent of field spelling. */
/** [lld] Refine the native product keys through shared field dependencies before naming. Keep a dependent nominal only with a representable family for every nested application. */
/** [lld] Keep the candidate with all its member type correspondences when selecting a representative. Only field and type argument edges enter the CLR load graph. Propagate nested policy positions before fixing constant arguments. */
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

/** [lld] The value of a vector: its lanes without a header, in place or behind an immutable range. The raw layout reads and writes it lane by lane. */
export function packedLanes(program: Program, id: TypeId): boolean {
    design();
}

export function storage(shapes: Shapes, type: TypeId): boolean {
    design();
}

export function movableOnly(shapes: Shapes, type: TypeId): boolean {
    design();
}

/** [lld] Allocate end names against the final product keys and the previously named policies before closing any product using an element policy. */
function namePolicies(program: Program, selected: Selection, table: mut<ShapeTable>, used: Set<string>): void {
    design();
}
