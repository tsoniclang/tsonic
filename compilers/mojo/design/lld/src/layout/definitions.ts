import type { StepInputs } from "./step-input.js";
import type { Changes } from "./changes.js";
/** [lld] The native definitions of generic classes, records, unions and routines. Use the full recovered binder even for a single application of a record or union. Compare passing conventions of whole arms, leaving parameters nested in a nominal payload to that payload. If a layout has only closed arms, takes whole arms as parameters or needs incompatible native shapes, a routine or enclosing layout cannot assume the source binder. Use the declaration of a passed step and its executor convention in the routine key. Combine raising and total applications when their exits follow that step and select the raising body. A parameter in an end that still requires a concrete type contributes its actual identity. Matching passing and copying forms do not make two concrete steps interchangeable. The same key preserves arguments required by the failure exit of an individual call. A required executor is an input of the selected routine and participates in its key. A class has one struct. Records, unions and optional values are structural and keep a comparison of their payloads. An ordinary routine stands in the struct if its text is the same for all applications, otherwise beside it. Constructors use their selector within the struct. A selected overload with no dependence on the native forms of its parameters keeps the parameters of the class even when another overload needs a different implicit input. When an application with no failure would call a raising representative, account for every selected caller, including closures. A closure has no group of its own. Split the callee if the caller has no failure exit. */
import type { IdList } from "@base/identity/list";
import type { InstanceKey } from "@core/storage/key";
import type { borrow } from "@platform/core";
import { design } from "../../design.js";
import { Contracts } from "./contracts.js";
import type { Intrinsic } from "../tree/intrinsic.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId } from "@core/storage/key";
import { type origins, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Definitions, type Representatives } from "@program/targets/definitions";
import { type TypeId } from "@types/rows/type-rows";
import { Generics } from "./generic.js";
import type { Layout } from "./layout.js";

/** [lld] One view of the demanded types, public identities and selected witnesses while forming native definitions. */
export class FamilySelection {
    readonly defined: borrow<Uint32Vector, defined>;
    readonly visible: borrow<Uint32Vector, visible>;
    readonly witnesses: borrow<Uint32Vector, witnesses>;

    constructor(defined: Uint32Vector, visible: Uint32Vector, witnesses: Uint32Vector) {
        design();
    }
}

export class Families {
    readonly stepInputs: StepInputs;
    readonly contracts: Contracts;
    readonly source: borrow<Definitions, layout>;
    readonly groups: Representatives;
    /** [lld] Allocate field positions from the open definitions once for this whole selection. */
    readonly changes: origins<Changes, program | layout>;
    readonly generics: Generics;

    /** [lld] Select the representatives and settle the same bounds used to test class membership, once the open and member positions are known. */
    constructor(program: Program, layout: Layout, selected: FamilySelection) {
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

    /** [lld] Whether an application of the struct has an end that the program plans. */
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
    /** [lld] The first application of the declaration, whatever body it has. */
    template(id: InstanceId): InstanceId {
        design();
    }

    /** [lld] Whether a function can choose between the bodies of this routine by the type, and whether one is needed. */
    chosen(id: InstanceId): boolean {
        design();
    }

    asked(id: InstanceId): boolean {
        design();
    }

    /** [lld] The applications between which that function chooses. */
    choices(program: Program, layout: Layout, first: InstanceId): IdList<InstanceKey> {
        design();
    }

    /** [lld] Whether the body depends on the native form of this argument of its class. */
    exposed(id: InstanceId, position: uint32): boolean {
        design();
    }

    constraint(program: Program, layout: Layout, type: TypeId): Intrinsic {
        design();
    }

    /** [lld] True for a group whose applications pass both Never and Failure as the error of the same step. */
    stepError(id: InstanceId): boolean {
        design();
    }

    routine(id: InstanceId): boolean {
        design();
    }

    applied(type: TypeId): boolean {
        design();
    }
}
