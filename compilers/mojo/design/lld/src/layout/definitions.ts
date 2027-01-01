/** [lld]
 * The native parameters of every generic definition, and the two limits of Mojo that split a method.
 * A class has one struct. Its parameters are all formals of its declaration in their order and under their
 * names, also with a single application. No passing form, end, copy, constructor or partial receiver
 * is compared between applications, and no class gets a layout key.
 */
import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { origins, uint32 } from "@platform/core";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { TypeId } from "@types/rows/type-rows";
import type { Contracts } from "./contracts.js";
import type { Layout } from "./layout.js";

/** [lld] Target keys for Definitions.refine. Each belongs to a method and has its example in 01-output.md. */
export const limitExecutor: uint32 = 1;
export const limitLoanForm: uint32 = 2;

export class Families {
    readonly contracts: Contracts;
    readonly source: origins<Definitions, program | layout>;
    readonly groups: Representatives;

    /** [lld]
     * Zero layout keys except for records and unions, whose payloads keep the present comparison of boxes and
     * loan forms. A routine key is limitExecutor if the written body ends a value of a parameter type and that
     * end needs the executor in this member only. It is limitLoanForm on the method whose written signature or
     * code cannot represent the loan: the callee if its parameter needs another declaration, the caller if only
     * its own local holds the loan. The key encodes both limits and the incompatible form itself, so one never
     * hides the other and equal forms stay together. Every other routine key is zero. Refine once. Contracts
     * read the result and split nothing.
     */
    constructor(program: Program, layout: Layout, visible: Uint32Vector, witnesses: Uint32Vector) {
        design();
    }

    /** [lld] Whether the definition has native parameters: a class or method with formals, or an open record or union. */
    applied(type: TypeId): boolean {
        design();
    }
    routine(id: InstanceId): boolean {
        design();
    }

    /** [lld]
     * Position of a formal in the native list: those of the class first, then those of the method. A parameter
     * that a trait supplies as associated type is left out, and the later ones move up. Null for such a parameter.
     */
    variable(owner: TypeId | null, routine: InstanceId | null, position: uint32): uint32 | null {
        design();
    }

    /** [lld]
     * A method stands inside the struct if its group is the first of its declaration. An additional group is a
     * function beside the struct whose first input names the application, or a static method for a constructor.
     */
    member(id: InstanceId, owner: TypeId): boolean {
        design();
    }

    /** [lld] The bodies that share one written body, for the signature of the calls in an adapter. */
    first(body: uint32): uint32 {
        design();
    }
    next(body: uint32): uint32 | null {
        design();
    }

    /** [lld] Records and unions only. Formals of the retained pattern, or whole arms where no consistent binder exists. */
    shapeCount(type: TypeId): uint32 {
        design();
    }
    shapeName(program: Program, type: TypeId, position: uint32): string | null {
        design();
    }
    /** [lld]
     * A field of type T takes any record or union as T. A field declared Wrap<T>, where the record or union Wrap has
     * two native forms, names its form through a compile-time choice on T, otherwise through one more native
     * parameter of the class. The class never splits for it.
     */
    shapeArgument(type: TypeId, image: TypeId, position: uint32): TypeId {
        design();
    }
    shapeVariable(owner: TypeId, source: TypeId): uint32 | null {
        design();
    }
    arm(union: TypeId, member: TypeId): TypeId {
        design();
    }
    /** [lld] Zero denotes absence. The other tag is one plus the closed arm index in this union's representative. */
    tag(program: Program, union: TypeId, member: TypeId): uint32 {
        design();
    }
}

/** [lld]
 * How the struct of a class relates to its arguments. `always` and `never` need no condition. `arguments` writes
 * `where conforms_to(T, ...)` for each parameter that a field stores by value. Read it from the declared fields.
 */
export class Condition {
    readonly holds: boolean;
    readonly parameters: Uint32Vector;
}
export function copyCondition(program: Program, layout: Layout, source: Definitions, type: TypeId): Condition {
    design();
}
/** [lld] Never holds for a class with an end of its own or one that can own itself. Such a struct is `Planned, not Deinitable`. */
export function endCondition(program: Program, layout: Layout, source: Definitions, type: TypeId): Condition {
    design();
}

/** [lld] The declared type of a field. It equals the closed type in a class without formals. */
export function openField(program: Program, source: Definitions, type: TypeId, position: uint32): TypeId {
    design();
}
