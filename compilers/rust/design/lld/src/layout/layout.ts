import type { Families } from "./definitions.js";
/** [lld]
 * A function pointer carried by a shared field uses the same failure convention at construction, in the field type and when called. The source call keeps its own verified effect.
 * Only a promised member can constrain an inherent receiver and compact its remaining inputs together. Free scalar winners keep their own native inputs behind the operation trait.
 * Use the same whole-result decision for a varying formal type and its concrete callers as in the family key. Preserve the selected convention of an open applied union.
 * Intersect compact value inputs across the selected implementations of a static member.
 * A field behind a direct parameter reference consumes its own address name only. Count all the interior names on the concrete target of a specialized field.
 * Use the precomputed end plan for native and explicit cleanup, including local calls and implementations. Resolve executor spelling only here after names have been assigned.
 * Borrow the release plan used to select the layout representatives. Never infer a release from reachability alone.
 * Only a retained read binder changes its input mode. A fixed argument follows the selected concrete representation.
 * One input plan chooses an owned small value, a shared generic reference or the natural mode. The same row controls the frame and direct handoff.
 * Owns: Native forms for selected types, loans and ends.
 * Seed physical recursion at owning indirections and propagate via selected ownership only.
 * For static bounds propagate actual stored loans and slice storage through named parts. Runtime jobs own their execution.
 * Derive the Rust storage graph from owned and support edges. Omit only a field
 * certified by Selection.independentField. Propagate support for hidden native
 * storage and captured values and use the same graph for actual Rust addresses.
 * Count no environment name for the certified field. Preserve address names.
 * Carry the final groups with the names. Reuse their single calculation of boxes and bitwise copies.
 * Excludes: Inferring source obligations from uses or walking a body.
 * A read of a nullable variable that retains a binder uses an optional reference to that binder. A fixed variable uses its selected closed representation.
 */

import { design } from "../../design.js";
import { type Requirement } from "@core/storage/layout";
import type { Selection, UnionSupply } from "@program/targets/publication/select";
import type { ClosureId, ExternalId, InstanceId } from "@core/storage/key";
import { pointer, viewAddress } from "./loan.js";
import { Boxes } from "./box.js";
import type { Mark } from "../tree/attribute.js";
import { type FieldName, FieldNames, type StructNames } from "./class.js";
import { type List } from "@platform/list";
import { Id } from "@base/identity/id";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "@platform/core";
import { Environments } from "./environment.js";
import { ArrowForm } from "../tree/type.js";
import { type PassingMode, type TypeId } from "@types/rows/type-rows";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import type { RoutineName } from "../tree/routine.js";

export class RoutineNames {
    constructor(count: uint32, closures: uint32) {
        design();
    }
    place(this: mut<RoutineNames>, id: ClosureId, path: string): void {
        design();
    }
    closure(id: ClosureId): string {
        design();
    }
    alias(this: mut<RoutineNames>, id: InstanceId, first: InstanceId): void {
        design();
    }

    add(this: mut<RoutineNames>, id: InstanceId, name: RoutineName): void {
        design();
    }
    /** [lld] Only a selected code body has a Rust routine spelling. */
    has(id: InstanceId): boolean {
        design();
    }
    at(id: InstanceId): RoutineName {
        design();
    }
}

/** [lld] Selected constants use the same Rust value namespace as functions. The dense source index never becomes a user constant name. */
export class ConstantNames {
    constructor(count: uint32) {
        design();
    }
    add(this: mut<ConstantNames>, index: uint32, name: string, path: string): void {
        design();
    }
    name(index: uint32): string {
        design();
    }
    path(index: uint32): string {
        design();
    }
}

export class ItemNames {
    readonly structs: StructNames;
    readonly routines: RoutineNames;
    readonly constants: ConstantNames;

    constructor(structs: owned<StructNames>, routines: owned<RoutineNames>, constants: owned<ConstantNames>) {
        design();
    }
}

export class EntryContext {
    readonly families: borrow<Families, families>;
    readonly test: boolean;
    readonly styleNames: boolean;
    readonly names: ItemNames;
    constructor(test: boolean, names: owned<ItemNames>, styleNames: boolean, families: Families) {
        design();
    }
}

export class Layout {
    readonly families: borrow<Families, context>;
    /** [lld] For the lifetimes of a struct and of a signature. */
    readonly program: borrow<Program, program>;
    bitwise(type: TypeId): boolean {
        design();
    }

    /** [lld] Select a small read once per concrete parameter of a direct internal body. Exclude receivers, entries, indirect or generic families, address needs, stored loans, suspension and result origins. */
    valueBinding(body: uint32, position: uint32): boolean {
        design();
    }

    /** [lld] Identify the shared reference chosen for a direct open read parameter. */
    referenceBinding(body: uint32, position: uint32): boolean {
        design();
    }

    /** [lld] Mark a selected native input whose link requires the exact String object. */
    requireString(this: mut<Layout>, id: ExternalId, position: uint32): void {
        design();
    }

    /** [lld] Both the native adapter and direct literal calls use the exact input choice from selection. */
    wholeString(id: ExternalId, position: uint32): boolean {
        design();
    }

    /** [lld] Read the binding decision at a direct call, accounting for the receiver ordinal. */
    /** [lld] A compact input at a static member call is the same slot
     * accepted by all implementations during the input join. The declared
     * member names the row. The ordinary position excludes the receiver. */
    memberInput(member: uint32, position: uint32): PassingMode | null {
        design();
    }
    inputMode(id: InstanceId, position: uint32): PassingMode | null {
        design();
    }

    carriesLoan(type: TypeId): boolean {
        design();
    }

    /** [lld] Whether the selected Rust storage actually names a lifetime. Shared loan duties remain unchanged. */
    lifetime(type: TypeId): boolean {
        design();
    }
    /** [lld] How many lifetimes the type names. 0 without a loan. The types inside are counted before the type that holds them. */
    lifetimeCount(type: TypeId): uint32 {
        design();
    }
    /** [lld] Through its fields, arms and elements, also behind a loan. */
    containsItself(type: TypeId): boolean {
        design();
    }
    /** [lld] An exclusive reference or a native type inside of it fixes a lifetime, so Rust does not shorten it. */
    fixesLifetimes(type: TypeId): boolean {
        design();
    }
    /** [lld] No stored Rust lifetime, slice or private foreign loan reaches this native argument. */
    independent(type: TypeId): boolean {
        design();
    }
    sliced(type: TypeId): boolean {
        design();
    }

    fields: FieldNames;
    readonly attributes: List<Mark>;
    readonly boxes: borrow<Boxes, context>;
    readonly test: boolean;
    readonly styleNames: boolean;
    lazyConstants: Uint32Vector;

    /** [lld] Does a visible consuming trait on the owned receiver precede a borrowed method of this name? Use the prelude and selected end names for both calls and hooks. On an open owner account for the consuming traits of every application. */
    consumes(type: TypeId, name: string): boolean {
        design();
    }

    ends(type: TypeId): boolean {
        design();
    }

    /** [lld] The selected Rust executor path, absent on targets without a described executor. */
    executorPath(): string | null {
        design();
    }

    /** [lld] Pass the selected executor at release unless the task, the sequence or the asynchronous sequence already owns it from the factory. */
    releaseExecutor(type: TypeId): string | null {
        design();
    }

    /** [lld] Find one child vector or boxed optional of the owner with bitwise siblings. Exclude an erased parent that requires a release step. */
    descendingField(type: TypeId): uint32 | null {
        design();
    }

    /** [lld] A direct recursive child and its parent end through Drop only if the child cannot move separately and no hook, executor or obligation needs the complete owner. */
    nativeDescent(type: TypeId): boolean {
        design();
    }

    /** [lld] Native release queue shared by the recursive group and executor form. */
    stepGroup(type: TypeId): uint32 | null {
        design();
    }

    requirementExecutor(key: Id<Requirement>): boolean {
        design();
    }

    /** [lld] Whether a Rust result of this type keeps a loan up to the end of a match: it carries a loan and has something to
     * end natively. Asked by emit/expressions/results for the form of a failure. */
    outlivesArm(type: TypeId): boolean {
        design();
    }

    /** [lld] Ordinary field destruction follows the selected order through a variant, a sole owning field or an array of at most one element. Containers of a hook-free native descent have only storage work. Propagate the need for explicit calls along the shared ownership edges. */
    nativeEnd(type: TypeId): boolean {
        design();
    }

    /** [lld] Choose an address of the complete stored enum at a selected formal position. Check every delivery class, the payload copy representation and the lifetime before allowing a temporary. */
    wholeInput(id: InstanceId, position: uint32, type: TypeId): boolean {
        design();
    }

    /** [lld] Require exact whole storage when a reference must survive. Only call inputs may borrow a nonescaping temporary. */
    wholeUnion(type: TypeId, supply: UnionSupply | null, temporary: boolean): boolean {
        design();
    }

    /** [lld] An exact borrowing result has the lifetime of its declared origins. */
    optionalReference(id: InstanceId): boolean {
        design();
    }

    wholeResult(id: InstanceId, type: TypeId): boolean {
        design();
    }

    /** [lld] The receiver itself implements Drop with a complete, nonthrowing hook. Require owned fields without release work. For a non-Copy field consult fieldExtraction on the concrete layout and ordinal. Reject any unknown or take, including a take followed by refill. An ended field without release work is replaced in place. */
    drops(program: Program, type: TypeId): boolean {
        design();
    }

    plainArrow(program: Program, type: TypeId): boolean {
        design();
    }
    plainMethod(program: Program, key: Id<Requirement>): boolean {
        design();
    }
    readonly selection: borrow<Selection, selection>;
    readonly structs: borrow<StructNames, context>;
    readonly routines: borrow<RoutineNames, context>;
    readonly constants: borrow<ConstantNames, context>;
    environments: Environments;
    arrow(program: Program, type: TypeId): ArrowForm {
        design();
    }
    /** [lld] Native representation of selected release groups and their effects. */
    readonly releasing: borrow<Releasing, context>;
    /** The other union with the same enum, with or without `null`. The type itself without one. */
    partner(type: TypeId): TypeId {
        design();
    }

    constructor(
        program: Program,
        attributes: owned<List<Mark>>,
        context: EntryContext,
        selection: Selection,
        fields: owned<List<FieldName>>,
    ) {
        design();
    }

    /** [lld] A structural parameter occurring only as the referent of
     * shared inputs to plain function pointers stands for their native
     * read view. A returned, stored or independently owned value uses
     * the owner type. Only the view can admit an unsized referent.
     */
    pointerView(type: TypeId, index: uint32): boolean {
        design();
    }

    /** [lld] Apply the rule of the plain types to a loan as this program represents it. A slice needs no address of its own, and a callable value without an environment is a function pointer. */
    pointer(type: TypeId, mode: PassingMode): boolean {
        design();
    }

    /** [lld] Whether a read of the value lends an address. Slices always do. */
    viewAddress(type: TypeId): boolean {
        design();
    }

    /** [lld] How a task ends a result that nobody claims: 0 nothing to end, 1 it cannot fail, 2 it can fail, 3 it needs the
     * executor. Called wherever a task starts, a value is yielded or a function starts a task for a table. */
    releasePolicy(output: TypeId): uint32 {
        design();
    }
}

/** [lld] The names of one field, counted from 1 in the struct. */
export class FieldLifetimes implements ImplicitlyCopyable {
    /** [lld] 0 if the field is no loan. */
    readonly address: uint32;
    /** [lld] The first name of the content and how many it has. In a loan for reading of a union or a slice it is the name of the address. */
    readonly first: uint32;
    readonly count: uint32;

    constructor(address: uint32, first: uint32, count: uint32) {
        design();
    }
}

/** [lld] The type whose struct names the lifetimes: the payload of an optional, otherwise the type itself. */
export function aggregate(program: Program, type: TypeId): TypeId {
    design();
}

/** [lld] How many lifetimes stand inside of a value of this type. 0 without a loan. */
export function insideCount(program: Program, layout: Layout, type: TypeId): uint32 {
    design();
}

/** [lld] Number fields in order. Reuse the first common name only for read loans proven by shared to have no independent use or replacement and live unchanged backing through every sibling use, with covariant Rust representation. Keep independent ranges for mutable or invariant contents and for unknown facts. The current shared interface provides no sibling proof. Preserve distinct names. The last position yields the resulting arity. */
export function fieldLifetimes(program: Program, layout: Layout, type: TypeId, position: uint32): FieldLifetimes {
    design();
}

/** [lld] Whether the struct of a type takes over names. False for a native type, a packed class, a type without fields and a type that
 * contains itself, which have one name. */
export function namesFields(program: Program, layout: Layout, type: TypeId): boolean {
    design();
}
