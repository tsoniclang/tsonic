/** [lld]
 * The type parameters and bounds of each generic function, class and arrow, from `Requirements.of` in its
 * order. First the parameters of the source, then the policies, each after its parameter's name, then the
 * others in the order of their needs. All needs of one parameter that take a policy share one policy
 * parameter with one interface for each member. A native need is a bound on the parameter itself.
 * Two bounds with a member of one name take the name of the interface in front, decided from declarations.
 * The writer of a head and the writer of a call read the same rows, so no second place forms them.
 */
import { design } from "../../design.js";
import type { BodyId } from "@core/storage/key";
import type { ImplicitlyCopyable, borrow, owned, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Requirements } from "@program/targets/needs/carry";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import type { RequirementId, Site } from "@program/targets/needs/need";
import type { Type } from "../../tree/type.js";

export class HeadParameter {
    readonly name: string;
    /** [lld] The position in the source, or null for an extra parameter. */
    readonly source: uint32 | null;
    readonly bounds: Type[];
    readonly requirements: RequirementId[];
    constructor(
        name: owned<string>,
        source: uint32 | null,
        bounds: owned<Type[]>,
        requirements: owned<RequirementId[]>,
    ) {
        design();
    }
}

export class Heads {
    constructor(program: Program, requirements: Requirements, written: WrittenDefinitions) {
        design();
    }
    of(own: BodyId): borrow<HeadParameter[], this> {
        design();
    }
    /** [lld]
     * One type argument for each parameter of the called head. For the way of a returned loan read what the
     * written body does with the result of this call: storedLoan or interfaceLoan gives Kept, a result that
     * the body returns gives the way of its own head, everything else gives Direct. Nobody else asks this.
     */
    arguments(own: BodyId, call: Site): Type[] {
        design();
    }
    /** [lld] The parameter through which the writer reaches this requirement, and the member. */
    member(own: BodyId, requirement: RequirementId): Member {
        design();
    }
}

export class Member implements ImplicitlyCopyable {
    readonly parameter: uint32;
    readonly name: string;
    readonly lendsReceiver: boolean;
    readonly keepsReceiver: boolean;
    constructor(parameter: uint32, name: string, lendsReceiver: boolean, keepsReceiver: boolean) {
        design();
    }
}
