/** [lld] Identify the arm through the shared union pattern, then select the corresponding member of the family representative. */
/** [lld] Join loan requirements across the members and the implementations selected by shared before choosing a native parameter or a stored place. */
import type { Intrinsic } from "../tree/intrinsic.js";
/** [lld] A single owned field declared as a parameter may carry a direct planned release. Require a standalone end on both the owner and the argument. Fix an argument that needs a container, explicit hook on the owner, executor, several effects or independent routine error contract. Other positions can still share. */
/** [lld] Give Definitions.releasePaths the native release classification for each closed actual. Compare the returned class at corresponding argument positions. A native release needs no additional work. A planned release must have one expressible operation and bound for every varying position. */
/** [lld] Read each selected expression through the body and its declared type through Definitions. Consult the exposed variable and class shapes to match declarations. A writer never reads verified storage rows or template arrays. */
/** [lld] A reached static requirement needs a corresponding native trait and method, otherwise keep the affected routine separate during refinement. */
/** [lld] A native class with fixed loan fields can share its type arguments when the members agree on the read and change origins. Match these two requirements separately from the argument capabilities. */
/** [lld] For a method family compare owner arguments and method arguments independently. Use one ordered list with owner positions first, including fixed positions before ranking. A constructor and a method requiring a partial receiver must remain with their struct. */
/** [lld] Use the final refined family to assign native generic positions. Compare every member with its representative at the same original position. A parameter that has a single actual in this family is fixed, including when a different family of the same declaration fixes it to another type. Use the method family for a free method, the struct family inside a struct. The native index is the rank among varying positions. */
/** [lld] Before joining a layout or routine, require a native path for every open type. Descend by nominal declaration and argument position, by list element and by the sole non-absent alternative of a native optional. Keep a distinct key for an unsupported shape, a boxed optional or a loan whose native form cannot be expressed. Preserve the difference between a loan of the payload and a value in an optional. Methods that differ may stay outside the common struct. */
/** [lld] Only a constructor or an operation which must run on the actual self can force separation of an owner. Permit specialized ordinary functions on the closed receiver. Compare the native move and copy contracts of arguments including the silent scalar case. */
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
    readonly source: origins<Definitions, program | layout>;
    readonly groups: Representatives;
    constructor(program: Program, layout: Layout, defined: Uint32Vector, visible: Uint32Vector) {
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
    /** [lld] Return the rank of the single varying parameter that supplies the release operation, or null for a fixed contract. */
    releaseParameter(program: Program, layout: Layout, owner: TypeId): uint32 | null {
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
