/** [lld]
 * A read record holds one address of each open field. Identify this from the recorded pattern before deciding whether the field also needs a scalar load.
 * Project each argument within its declaration. This includes applied constructors, joined arms, reference wrappers and the inputs and result of a stored function pointer. A release specialization cannot fix a struct field. A callback input naming a stored owner uses the read slot or the associated projection chosen by layout.
 * A closed argument serving only as a function pointer referent uses the referent of the checked read representation, including str for text.
 * Use the native constructor witness with its captures as the argument of a closed application.
 * A read of an open scalar field in an all-read pattern carries the same address as the open declaration. Keep the original loan on the field.
 * Keep the original signed integer, character or truth value for a native
 * const argument. The u32 extent uses an unsuffixed decimal for usize.
 * For a routine module use the selected visible unique alias of a complete application. Keep the underlying nominal path and arguments available to generic substitution and public exposure.
 * Apply a tagged type in the exact binder order of the shared union.
 * Supply the concrete family arguments in both the owning and borrowed forms of a tagged type.
 * Retain the lifetime count of an applied struct independently of its type arguments.
 * Owns: The type of Rust for a value, a loan, an input and a function value.
 * Use the actual arguments on a closed nominal and the declared arguments when writing a shared field.
 * Closed nominal arguments use the same cached value rows as other closed storage. No type cache entry contains a template parameter.
 * Render a type constructor argument as a type witness. Each closed constructor including its
 * captures has its own identity within this program. The witness carries no data or operations.
 * Append the concrete storage arguments of a class after the ordinary arguments at each use.
 * An application of an all-read record takes the selected type of every field, preserving its address and content positions. Keep the occurrence names on the enclosing application.
 * Use nativeArgument for a constant argument of an applied type. It is a compile-time argument and has no value representation.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { Layout } from "../../layout/layout.js";
import type { Lending, LentNames } from "../../layout/origins.js";
import type { ImplicitlyCopyable, borrow, mut, uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Program } from "@program/rows/program";
import type { PassingMode, TypeId, TypeRow } from "@types/rows/type-rows";
import { Type } from "../../tree/type.js";
import type { Bounds } from "../../layout/bounds.js";
import type { IdList } from "@base/identity/list";
import type { Run } from "../../tree/run.js";
import type { InstanceId } from "@core/storage/key";

/** [lld] A consuming implementation can fix some positions of the owner.
 * Only its predicates use this substitution. Struct fields stay in declaration scope. */
export class ReleaseScope implements ImplicitlyCopyable {
    readonly owner: TypeId;
    constructor(owner: TypeId) {
        design();
    }
}

export class Forms {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;

    constructor(program: Program, layout: Layout) {
        design();
    }
}

/** [lld] Name the non-absent enum of a selected union, independent of the enclosing option. */
export function choiceType(tree: mut<Tree>, forms: Forms, id: TypeId, loan: boolean): Type | null {
    design();
}

export function armType(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    design();
}

export function nativeArgument(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    design();
}

/** [lld] Build the object row from its Rust trait path and the layout lifetime. Use one representation for static and loan-carrying implementors throughout native type composition. */
export function objectType(tree: mut<Tree>, forms: Forms, id: TypeId, ownedObject: boolean): Type {
    design();
}

export function valueRow(tree: mut<Tree>, forms: Forms, id: TypeId): Id<Type> | null {
    design();
}

export function valueType(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    design();
}

/** [lld] A plain string read borrows str. A mutable address and a loan of an exact stored owner keep the String representation. */
export function contentType(tree: mut<Tree>, forms: Forms, id: TypeId, mode: PassingMode, bound: boolean): Type | null {
    design();
}

/** [lld] Give an occurrence the names that a signature has for it. Called for the result and for each input by routine, types/arrow,
 * types/interface, adapters/entry and adapters/foreign. */
export function lentType(tree: mut<Tree>, type: Type, lending: Lending, names: LentNames): Type {
    design();
}

/** [lld] Append the names of a content to Tree.lifetimes and return the first position. Used by lentType and for the implementation of a method. */
export function namesOf(tree: mut<Tree>, lending: Lending, names: LentNames): uint32 {
    design();
}

/** [lld] The type of a field with the names that its struct gives it. Called for the declaration of a struct. */
/** [lld] An independent field stores a permanent environment, including behind Option. Never change a shared value row. */
export function borrowedScalar(forms: Forms, owner: TypeId, position: uint32): boolean {
    design();
}

export function borrowedRecordField(forms: Forms, owner: TypeId, position: uint32): boolean {
    design();
}

/** [lld] Read the selected storage and lifetime names for this field. */
export function fieldType(tree: mut<Tree>, forms: Forms, owner: TypeId, position: uint32): Type | null {
    design();
}

export function carriesAddress(forms: Forms, id: TypeId): boolean {
    design();
}

/** [lld] Read a string payload as str, including optional and tagged loans. */
export function lentArm(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    design();
}

export function rustPath(tree: mut<Tree>, path: string): string {
    design();
}

/** [lld] Borrow the cached Rust storage type of a whole enumeration. The caller supplies the lifetime through the usual origin selection. */
export function wholeType(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    design();
}

/** [lld] Return the native referent for a closed callback input shared by the struct,
 * field and routine. A by-value input is its own stored type. */
export function readArgument(tree: mut<Tree>, forms: Forms, id: TypeId): Type | null {
    design();
}

export function parameter(index: uint32): Type {
    design();
}

export function readParameter(index: uint32): Type {
    design();
}

export function readType(bounds: Bounds, id: InstanceId, position: uint32): Type | null {
    design();
}

export function argument(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | ReleaseScope | null,
    open: TypeId | null,
    id: TypeId,
): Type {
    design();
}

export function nominalApplication(tree: mut<Tree>, forms: Forms, id: TypeId, actuals: Run<Type>): Type {
    design();
}

export function typeArguments(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | ReleaseScope | null,
    open: TypeId | null,
    id: TypeId,
): Run<Type> {
    design();
}

export function wrapped(tree: mut<Tree>, storage: Type, value: Type): Type {
    design();
}

export function constructorWitness(tree: mut<Tree>, id: TypeId, captures: IdList<Type>): Type {
    design();
}

export function joinArms(forms: Forms, type: TypeId): IdList<TypeRow> {
    design();
}

export function joinContract(tree: mut<Tree>, forms: Forms, row: uint32): Type {
    design();
}
