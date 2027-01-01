/** [lld] A parameter supplied by another parameter is omitted from the native parameter list and from its matching call arguments. Rank only the independent varying positions. Use final shared requirement effects after native splits. */
import type { Contracts } from "./contracts.js";
/** [lld] Refine static calls by the availability of the selected native method and its passing and failure proof. A failed proof gives a distinct key. Keep receiver identity by declared parameter. */
/** [lld] A native optional contributes no type declaration and no independently ranked positions. Project its payload in the enclosing use. For a tagged field verify every open argument by shared projection before using the binder through a containing list or class. */
/** [lld] An optional uses the native payload convention. Compare its release, implicit copy and loan form rather than requiring a class layout for the optional itself. Split boxed payloads and a span versus a pointer. */
/** [lld] Refine a shared tagged payload by representations and native parameter capabilities in pattern order. Project the arguments of both images through SharedShape.argument. Use arm positions only for a family without a consistent parameter projection. Keep absent and fixed arms concrete. Do not merge distinct boxes, release paths or native loan conventions. */
/** [lld] Identify the arm through the shared union pattern, then select the corresponding member of the family representative. */
/** [lld] Join loan requirements across the members and the implementations selected by shared before choosing a native parameter or a stored place. */
import type { Intrinsic } from "../tree/intrinsic.js";
/** [lld] A planned release is a native bound: Planned without an error, Failing with Failure. An argument whose release has no method keeps its own key. */
/** [lld] An argument key contains its native passing form and whether it is a plain number, natively released, Planned or Failing. Copyable and movable arguments have the same key. */
/** [lld] Rank each member by the arguments that have a copy. The first member supplies the bounds, so it must have the weakest bound in every position. Split a family without such a member by its copies. A struct whose copy depends on its arguments conforms to Copyable under that condition. */
/** [lld] Read each selected expression through the body and its declared type through Definitions. Consult the exposed variable and class shapes to match declarations. A writer never reads verified storage rows or template arrays. */
/** [lld] A reached static requirement needs a corresponding native trait and method, otherwise keep the affected routine separate during refinement. */
/** [lld] A native class with fixed loan fields can share its type arguments when the members agree on the read and change origins. Match these two requirements separately from the argument capabilities. */
/** [lld] For a method family compare owner arguments and method arguments independently. Use one ordered list with owner positions first, including fixed positions before ranking. A constructor and a method requiring a partial receiver must remain with their struct. */
/** [lld] Use the final refined family to assign native generic positions. Compare every member with its representative at the same original position. A parameter that has a single actual in this family is fixed, including when a different family of the same declaration fixes it to another type. Use the method family for a free method, the struct family inside a struct. The native index is the rank among varying positions. */
/** [lld] Before joining a layout or routine, require a native path for every open type. Descend by nominal declaration and argument position, by list element and by the sole non-absent alternative of a native optional. Keep a distinct key for an unsupported shape, a boxed optional or a loan whose native form cannot be expressed. Preserve the difference between a loan of the payload and a value in an optional. Methods that differ may stay outside the common struct. */
/** [lld] Only a constructor or an operation which must run on the actual self can force separation of an owner. Separate only the members that differ: the 101 applications of Id with an equal constructor keep one struct when one application has another. Permit specialized ordinary functions on the closed receiver. Compare the native move and copy contracts of arguments including the silent scalar case. */
/** [lld] Refine common host definitions by native representation, ownership, parameter constraints and links. A difference may separate candidates, never join them. Keep the final representative and multiplicity for each definition. A singleton has no Mojo type parameters. */
import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { origins, uint32 } from "@platform/core";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

export class Families {
    readonly contracts: Contracts;
    readonly source: origins<Definitions, program | layout>;
    readonly groups: Representatives;
    constructor(
        program: Program,
        layout: Layout,
        defined: Uint32Vector,
        visible: Uint32Vector,
        witnesses: Uint32Vector,
    ) {
        design();
    }
    /** [lld] The body of the representative of this routine. A closure represents itself. */
    first(body: uint32): uint32 {
        design();
    }
    /** [lld] The next body with the same definition, or null after the last one. */
    next(body: uint32): uint32 | null {
        design();
    }
    /** [lld] Number of positions before projecting away fixed arguments, in the order of the retained union binder. */
    shapeCount(type: TypeId): uint32 {
        design();
    }
    /** [lld] Return a formal spelling in binder order, or the head of a varying arm in payload order. */
    shapeName(program: Program, type: TypeId, position: uint32): string | null {
        design();
    }
    /** [lld] Project an occurrence through the family's pattern. Require the unique corresponding argument, even for a use in a different open declaration. */
    shapeArgument(type: TypeId, image: TypeId, position: uint32): TypeId {
        design();
    }
    /** [lld] Resolve the identity of a variable or complete payload to a varying parameter of this union. */
    shapeVariable(owner: TypeId, source: TypeId): uint32 | null {
        design();
    }
    /** [lld] Give the native parameters that decide whether an application of this struct has a copy. Empty if the struct always or never has one. */
    copied(program: Program, layout: Layout, type: TypeId): Uint32Vector {
        design();
    }
    variable(owner: TypeId | null, routine: InstanceId | null, position: uint32): uint32 | null {
        design();
    }
    /** [lld] A singleton layout has its own arm. Otherwise take the checked member to the open witness and from there to the representative, using the shared correspondence in both directions. */
    arm(union: TypeId, member: TypeId): TypeId {
        design();
    }
    /** [lld] Zero denotes absence. The other tag is one plus the closed arm index in this union's representative. */
    tag(program: Program, union: TypeId, member: TypeId): uint32 {
        design();
    }
    member(id: InstanceId, owner: TypeId): boolean {
        design();
    }
    constraint(program: Program, layout: Layout, type: TypeId): Intrinsic {
        design();
    }
    routine(id: InstanceId): boolean {
        design();
    }
    applied(type: TypeId): boolean {
        design();
    }
}
/** [lld] The declared type of a field with the variables of its definition. Null outside a shared definition. */
export function openField(program: Program, source: Definitions, type: TypeId, position: uint32): TypeId | null {
    design();
}
