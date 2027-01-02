import { Disposals } from "./questions.js";
import type { ReadHeads } from "./union.js";
import type { Language, Supply } from "@program/targets/needs/answers";
import type { Requirements } from "@program/targets/needs/carry";
import type { Need, NeedId, Answer, Rules, Parameter } from "@program/targets/needs/need";
import type { Range } from "@program/targets/needs/range";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import type { Groups } from "@program/targets/needs/groups";
import type { BindingRef } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Constructors } from "./constructors.js";
import type { Joins } from "./joins.js";
import type { EndPlan } from "./ends.js";
/** [lld]
 * An identity or disposal over a composite subject requires the entire applied type. Carry it unchanged over a non-expanding edge, including a native generic handle.
 * Represent read parameters of a class once, before native storage arguments, in source position order. Share each slot across all fields and methods of that type. A projection needs no slot.
 * Read each routine binder once from the declared subject, skipping aliases. Compare its applications only for different end handling, never for whether to quantify the binder.
 * Retain the collapse-prone union patterns of the shared definitions next to their native layout choices.
 * Share the local class declaration index between native copies and constructor projections.
 * Read ordinary record binders directly from the shared pattern. Only all-read storage or a field with a distinct representation changes the native width.
 * Classify an immutable read from its written parameter and the propagated operations.
 * A read-only binder takes ?Sized. An owner also needed by value keeps its own type.
 * First use the owner or a coherent associated view. Only when neither can express
 * the declared range may an additional read type be supplied under rule 62.
 * Count each such head separately with the owner position and the read requirement.
 * A storage end for a record needs both its consuming operation and the bounds of its owned fields.
 * Retain the whole subject for an ordinary use. On expansion retain only proper parts, so the
 * supplier never asks the same growing question of itself. Give shared the original End on each owned part.
 * Read the supplied operations for the whole record at its declared End. Join failure and executor
 * independently. A storage end consumes the record through that operation even when it is not a bare binder.
 * Keep a record parameter generic if all its fields use native destruction, even for a single application.
 * Keep copy and consuming end requirements on the routine or the conditional implementation that uses them. A field's consuming end does not constrain an unrelated borrowing method.
 * Index a declared class by its source identity to read the written fields independently of any caller.
 * A native word shape requires its element bound on the enclosing declaration. Forward an atomic operation through the corresponding open subject.
 * Compare layout duties through the published binding map of the written definition. Discarded branches have no application binding.
 * A Rust const parameter has its own identity without a field.
 * Only unused type parameters require PhantomData.
 * Owns the native answer and supply operations for shared rule 62. Shared alone carries requirements and groups bodies.
 * Answer each checked need against its declared range. Include library and native declarations. Bind by source declaration,
 * parameter position and enclosing arrow. Do not consult the number of applications or rank a witness to find the contract.
 * Use one ordered occurrence per checked site. An answer covers only the properties that its supplier preserves.
 * For a closed subject provide its exact operation. For an open subject give shared the required native obligations
 * on the substituted argument, retaining the enclosing operation for a composite and the call's actual substitution.
 * Follow the table in 01-output.md, Generic definitions in Rust, for every need and declared range.
 * Use the existing Family binder for a generic associated type. Use one associated number per Rust
 * representation when coherent. For distinct identities on one representation, keep the
 * source binder and project its representation and associated number. Preserve aliases and loans.
 * A bare length uses the original const. For an exact extent computed from a number,
 * use the same argument position for a number type with an associated value, array
 * storage and projected number. An open caller projects from its own number.
 * A growing value-only number takes its ordinary argument on every edge.
 * Check coherence of the complete trait reference for an open call to multiple bodies. A closed call
 * always has its selected body. A native consuming trait suffices for a fallible end. Distinguish
 * a fixed local marker at a foreign leaf from the associated marker of the subject. Derive the latter
 * from the element through each runtime carrier. Neither needs a new parameter. Overlapping Rust
 * implementations alone never license a supplied operation. Check all existing binders first.
 * Use native support first. A supplied argument cites one agreed rule. No rule permits a second body.
 * Neither physical storage classification nor the location of a method may add a routine group.
 * Publish the type and field shapes before choosing names. Read the requirements and site supplies of the final definitions
 * once for signatures, uses and nested arrows. Keep the original domain, ABI, effects and cleanup on each closed call.
 * Use shared Subject for receiver aliases, open positions and nested arguments. A callee bound belongs to the actual
 * subject of this call. Do not move a method bound to a class unless the field or implementation requires it.
 * A nominal type carries its own inner loans. Preserve the outer lifetimes of &R and &mut R, including returned fields.
 * A synthetic read of a borrowed formal may use its whole-result convention only on proof of the same complete address.
 * A string view, a reference into a payload and a newly assembled arm require their own Lend evidence.
 * Check optional payload correspondence by membership and real field position. One class has one declaration.
 * Only a structural record or union may have different layout keys. Keep identity, recursive boxes and packed fields.
 * An all-read record has independent storage parameters for its fields and owns none of the pointed-to values.
 * Read Shape at each use of an opaque field. Use the owner binder once when a method parameter names it.
 * Compute physical destruction with EndPlan. Require the whole declaration for Drop. A hook that cannot cover it
 * requires an explicit operation. Propagate physical duties along owning fields, excluding loans and markers.
 * A type without a selected end has no hook body in this selection.
 * Keep the real hook receiver, executor, failure and queue. A queue step may reuse an ordinary operation with
 * the same layout, hook and effect. An ordered storage end consumes its element even without a local end.
 * Use the same physical facts for bounds and implementations. A bitwise application cannot erase an owned transfer.
 */
import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { borrow, ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { TypeId } from "@types/rows/type-rows";
import type { FieldNames } from "./class.js";

import type { Bounds, NativeRequirements } from "./bounds.js";

/** [lld] Resolve native obligations before forming groups. No output names or representative-dependent input. */
export class NativeForms implements Language {
    readonly mixed: Parameter;
    /** [lld] Register Read and owner types once. Each need alone remains native.
     * Supply the registered answer to the combined head after propagation. */
    constructor(program: Program) {
        design();
    }
    /** [lld] Return the named rule table of this target. Each entry has its own reviewed evidence and level. */
    rules(): borrow<Rules, this> {
        design();
    }
    /** [lld] Check the whole declared range, including every admissible member signature. */
    answer(_need: Need, _range: Range): Answer {
        design();
    }
    /** [lld] A requirement on storage belongs to the declaring type.
     * A method that merely uses it keeps the obligation on the method. */
    onClass(need: Need): boolean {
        design();
    }
    /** [lld] Supply native constructors from the required operations on their
     * own elements. Leave an opaque operation on its entire receiver. A computed
     * extent needs the checked term of the caller for projection. No division is available. */
    supply(id: NeedId, need: Need, subject: TypeId, grows: boolean): Supply {
        design();
    }
}

/** [lld] Plan one physical binding end. Permit native Drop only where all physical members of that slot admit it. Preserve failures and executor work from the written end. */
export class BindingEnd implements ImplicitlyCopyable {
    readonly needed: boolean;
    readonly native: boolean;
    readonly fails: boolean;
    readonly executor: boolean;
    constructor(needed: boolean, native: boolean, fails: boolean, executor: boolean) {
        design();
    }
}

export class Families {
    readonly joins: Joins;
    readonly constructors: Constructors;
    /** [lld] All obligations for declarations and all suppliers by original call site. */
    readonly requirements: borrow<Requirements, requirements>;
    /** [lld] The joined body for each definition and each arrow built on a retained side. */
    readonly fieldReads: borrow<ReadHeads, rules>;
    readonly written: borrow<WrittenDefinitions, rules>;
    readonly ends: borrow<EndPlan, ends>;
    readonly bounds: Bounds;
    readonly disposals: Disposals;
    readonly source: borrow<Definitions, rules>;
    /** [lld] Borrow the partition owned by requirements. */
    groups(): borrow<Groups, this> {
        design();
    }
    /** [lld] Seal the representation once the physical end requirements of generic hooks hold. An infallible hook without an executor has the same storage whether invoked by Drop or by a consuming end. Group it by the selected hook. If any member requires consumption, require it for every receiver of that layout and propagate to owners before refining again. Preserve public paths and use actual arguments for exposed applications. Physical destruction cannot change the shared group. */
    constructor(program: Program, ends: mut<EndPlan>, rules: NativeRequirements, requirements: Requirements) {
        design();
    }
    /** [lld] For an open binding use its own checked occurrence in the application for physical storage. A proof-only binding retains its declared type and cannot acquire storage from a sibling. */
    bindingStorage(body: SelectedBody, ref: BindingRef): TypeId {
        design();
    }
    /** [lld] Resolve the native constructor of an identity or disposal operand,
     * or the recursive release implementation of a record. Never take the
     * projected arguments from this lookup. Index once across supplied rows. */
    operandHead(index: uint32): TypeId | null {
        design();
    }

    /** [lld] Look up the operation of the written record need, joining failure
     * and executor use independently. Its physical head supplies only a name. */
    recordOperation(id: NeedId): uint32 {
        design();
    }

    /** [lld] The written end joins failure and executor needs across applications. Use the mapped physical binding and variation of the slot to decide if Rust must perform work. A closed binding uses its own release plan. */
    bindingEnd(body: SelectedBody, ref: BindingRef): BindingEnd {
        design();
    }
    /** [lld] Obtain the native operation of a written element from the end
     * requirements on its parameter. The same bound supplies both the
     * instruction and its signature. A failure-capable operation covers a
     * total one. Prefer the available executor form within either kind. */
    elementOperation(body: SelectedBody, type: TypeId): uint32 {
        design();
    }
    /** [lld] The type that supplies the end body for this operation and retained receiver. */
    releaseOwner(owner: TypeId): TypeId {
        design();
    }

    /** [lld] Use native destruction for this field only if all members permit it. */
    nativeField(owner: TypeId, position: uint32, field: TypeId): boolean {
        design();
    }
    /** [lld] Whether the release of this explicit owner needs the actual type in this slot. Use the selected hook's receiver and retain fixed arguments through contained storage. */
    fixedRelease(program: Program, owner: TypeId, position: uint32): boolean {
        design();
    }
    /** [lld] Count the parameters in declaration order for an applied nominal or union layout. */
    arity(program: Program, type: TypeId): uint32 {
        design();
    }
    /** [lld] Read the corresponding argument in a closed layout or the retained open substitution at a use. */
    argument(program: Program, type: TypeId, image: TypeId, index: uint32): TypeId {
        design();
    }
    /** [lld] Count declared arguments followed by native storage applications in field order. Reuse one slot for repeated occurrences of the same declared application. */
    width(program: Program, type: TypeId): uint32 {
        design();
    }

    /** [lld] The same field classification which assigns opaque storage records every binder used for an associated projection. */
    projects(owner: TypeId, position: uint32): boolean {
        design();
    }

    /** [lld] An application of a nominal constructor parameter uses its associated type and has no extra field slot. Use a field slot only for distinct opaque storage. An atomic word is the associated cell of its declared element. */
    fieldSlot(type: TypeId, field: uint32): uint32 | null {
        design();
    }
    /** [lld] On a class storing a callback record, name one additional read type for each
     * owner parameter also used as that record's read referent. All matching fields share it.
     * The two directions map class positions to storage positions and back. */
    readSlot(owner: TypeId, position: uint32): uint32 | null {
        design();
    }
    readOwner(owner: TypeId, position: uint32): uint32 | null {
        design();
    }
    /** [lld] Honor the declaration's failure proof on each pointer field, including a total
     * supplier for an open field. A signature that also occurs outside a field must
     * still support its own selected failures. Index position zero by signature for
     * failure and positions one onward for scalar input adaptations. */
    callbackFails(signature: TypeId): boolean {
        design();
    }

    /** [lld] The scalar input of a function type held by an open callback field keeps
     * the reference of that field at every use, including closed indirect calls. */
    callbackScalar(signature: TypeId, position: uint32): boolean {
        design();
    }

    /** [lld] Return a closed argument at a struct use. Additional slots carry a native field type. */
    storageArgument(program: Program, type: TypeId, index: uint32): TypeId {
        design();
    }

    /** [lld] Whether this binder occurs in an emitted field. */
    stored(program: Program, type: TypeId, position: uint32): boolean {
        design();
    }
    /** [lld] Require the field's own consuming operation on a nested generic class outside the owner's recursive component. */
    nestedEnd(program: Program, owner: TypeId, position: uint32): boolean {
        design();
    }

    /** [lld] Does a physical end explicitly release a field which contains this binder? */
    orderedStorage(program: Program, type: TypeId, position: uint32): boolean {
        design();
    }
    /** [lld] A fresh field name only for applied layouts with missing parameters. */
    marker(program: Program, fields: FieldNames, type: TypeId): string | null {
        design();
    }
    declaredCopy(id: InstanceId, type: TypeId): boolean {
        design();
    }
    bitwise(type: TypeId): boolean {
        design();
    }
    /** [lld] Use declared binder positions, including for a single application. Owner positions precede method positions. */
    varying(id: InstanceId, position: uint32): boolean {
        design();
    }
    /** [lld] Identify a retained variable using its declaration and position. A fixed argument has no Rust binder. */
    binder(program: Program, id: InstanceId, open: TypeId): uint32 | null {
        design();
    }
    generic(id: InstanceId): boolean {
        design();
    }
    applied(type: TypeId): boolean {
        design();
    }
}
