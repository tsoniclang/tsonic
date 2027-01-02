import type { Language, Supply, Terms, Requirements } from "@program/targets/needs/carry";
import type { Need, Answer, Separate, Subject, Rules } from "@program/targets/needs/need";
import type { Range } from "@program/targets/needs/range";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import type { Groups } from "@program/targets/needs/groups";
import type { StepInputs } from "./step-input.js";
import type { Changes } from "./changes.js";
/** [lld]
 * Owns the native answer and supply operations for shared rule 62. Shared alone carries requirements and groups bodies.
 * Answer each checked need against its declared range. Include library and native declarations. Bind by source declaration,
 * parameter position and enclosing arrow. Do not consult the number of applications or rank a witness to find the contract.
 * Use one ordered occurrence per checked site. An answer covers only the properties that its supplier preserves.
 * For a closed subject provide its exact operation. For an open subject give shared the required native obligations
 * on the substituted argument, retaining the enclosing operation for a composite and the call's actual substitution.
 * Use native support first. A supplied argument cites one agreed rule. A separate body cites two, in order.
 * Neither physical storage classification nor the location of a method may add a routine group.
 * Publish the type and field shapes before choosing names. Read the requirements and site supplies of the final definitions
 * once for signatures, uses and nested arrows. Keep the original domain, ABI, effects and cleanup on each closed call.
 * Use the declaration's binder even for one use. Match optional and tagged shapes by source member.
 * The native type carries its own nested origins. Validate the full Shape and Lend positions before publishing them.
 * Keep one struct per class. Bounds needed only for a method stay there. A constructor retains its installation order.
 * Record storage powers by full owner and method position, including omitted native arguments. No packed bit per
 * position in a machine word. Count and compare the complete sequence. It cannot choose the verified body.
 * Associate each End with its own step, pending failure and executor. Preserve independent failures in the same proof.
 * Take the selected direct call or supplied operation from its site, including a call choosing among groups.
 * Use all argument positions. The number of alternatives cannot cause a local split or a chooser on argument zero.
 */
import type { borrow } from "@platform/core";
import { design } from "../../design.js";
import { Contracts } from "./contracts.js";
import type { Intrinsic } from "../tree/intrinsic.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId } from "@core/storage/key";
import { type origins, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Definitions } from "@program/targets/definitions";
import { type TypeId } from "@types/rows/type-rows";
import { Generics } from "./generic.js";
import type { Layout } from "./layout.js";

/** [lld] One view of the demanded types and public identities while forming native definitions. */
export class FamilySelection {
    readonly defined: borrow<Uint32Vector, defined>;
    readonly visible: borrow<Uint32Vector, visible>;

    constructor(defined: Uint32Vector, visible: Uint32Vector) {
        design();
    }
}

/** [lld] The answers are the table of design/hld/01a-generic-answers.md, and each rule is one of its headings. Resolve native obligations before forming groups. No output names or representative-dependent input. */
export class NativeForms implements Language {
    constructor(program: Program, layout: Layout, source: Definitions) {
        design();
    }
    /** [lld] Return the named rule table of this target. Each entry has its own reviewed evidence and level. */
    rules(): borrow<Rules, this> {
        design();
    }
    /** [lld] Check the whole declared range, including every admissible member signature. */
    answer(need: Need, range: Range): Answer {
        design();
    }
    /** [lld] Keep the outer operation and every component. A growing edge can only return a finite supply. */
    supply(need: Need, subject: Subject, terms: Terms, grows: boolean): Supply | Separate {
        design();
    }
    /** [lld] Read the identity of the admitted representation for a permitted Shape division. Equal numbers require equal full shapes. */
    form(need: Need, actual: TypeId): uint32 {
        design();
    }
}

export class Families {
    /** [lld] All obligations for declarations and all suppliers by original call site. */
    readonly requirements: Requirements;
    /** [lld] The joined body for each definition and each arrow built on a retained side. */
    readonly written: WrittenDefinitions;
    readonly stepInputs: StepInputs;
    readonly contracts: Contracts;
    readonly source: borrow<Definitions, layout>;
    /** [lld] Allocate field positions from the open definitions once for this whole selection. */
    readonly changes: origins<Changes, program | layout>;
    readonly generics: Generics;

    /** [lld] Use the requirements of shared definitions to bind each native position once. Retain the same constraints for every use of the class. */
    constructor(program: Program, layout: Layout, selected: FamilySelection) {
        design();
    }
    /** [lld] Borrow the partition owned by requirements. */
    groups(): borrow<Groups, this> {
        design();
    }
    /** [lld] Whether the body needs arguments that Mojo can end by itself. A method then has a condition, a function a bound. */
    ended(id: InstanceId, position: uint32): boolean {
        design();
    }

    /** [lld] The parameter of the class that an own parameter of the method names. */
    alias(program: Program, layout: Layout, id: InstanceId, position: uint32): uint32 | null {
        design();
    }

    first(body: uint32): uint32 {
        design();
    }

    next(body: uint32): uint32 | null {
        design();
    }

    shapeCount(type: TypeId): uint32 {
        design();
    }

    shapeName(program: Program, type: TypeId, position: uint32): string | null {
        design();
    }

    shapeArgument(type: TypeId, image: TypeId, position: uint32): TypeId {
        design();
    }

    shapeVariable(owner: TypeId, source: TypeId): uint32 | null {
        design();
    }

    variable(owner: TypeId | null, routine: InstanceId | null, position: uint32): uint32 | null {
        design();
    }

    arm(union: TypeId, member: TypeId): TypeId {
        design();
    }

    tag(program: Program, union: TypeId, member: TypeId): uint32 {
        design();
    }

    /** [lld] The parameters of the struct that its objects own. They decide whether it has a copy, and whether Mojo can end it. */
    held(program: Program, type: TypeId): Uint32Vector {
        design();
    }

    copyable(program: Program, layout: Layout, type: TypeId): boolean {
        design();
    }

    /** [lld] Whether a planned end is possible in the declared range of this struct. */
    ends(type: TypeId): boolean {
        design();
    }

    /** [lld] Whether the body stands in the one struct of its class, with the parameters of that struct. */
    member(id: InstanceId): boolean {
        design();
    }

    /** [lld] What Mojo may do with a value of this parameter of the struct: 0 only move it, 1 also end it, 3 also copy it. */
    floor(program: Program, layout: Layout, type: TypeId, position: uint32): uint32 {
        design();
    }

    extraFloor(program: Program, layout: Layout, type: TypeId, number: uint32): uint32 {
        design();
    }

    /** [lld] Whether a value of this declared type only moves in the body of a routine, though its type here is a number. */
    passes(program: Program, layout: Layout, id: InstanceId, declared: TypeId): boolean {
        design();
    }
    /** [lld] Whether the body depends on the native form of this argument of its class. */
    exposed(id: InstanceId, position: uint32): boolean {
        design();
    }

    constraint(program: Program, layout: Layout, type: TypeId): Intrinsic {
        design();
    }

    /** [lld] Whether this particular release operation binds its error type in the signature. */
    stepError(id: InstanceId, position: uint32): boolean {
        design();
    }

    /** [lld] The storage powers of owner and routine parameters at their full declared positions, in order. */
    powers(id: InstanceId): Uint32Vector {
        design();
    }

    routine(id: InstanceId): boolean {
        design();
    }

    applied(type: TypeId): boolean {
        design();
    }
}
