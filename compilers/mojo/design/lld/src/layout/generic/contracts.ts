/** [lld]
 * The traits of own interfaces, and the member types of a type function. A trait exists for each entry of the shared member
 * table that is bound. Its methods have the declared signature, with the receiver, the loans, the failure and the executor of
 * the declared contract, which covers every implementation of the program and its libraries, used or unused.
 */
import { design } from "../../../design.js";
import type { List } from "@platform/list";
import type { borrow, uint32 } from "@platform/core";
import type { DeclarationId } from "@names/declarations/declaration";
import type { Program } from "@program/rows/program";
import type { Requirements } from "@program/targets/needs/carry";
import type { Members } from "@program/targets/needs/members";
import type { TypeId } from "@types/rows/type-rows";

export class Trait {
    readonly contract: DeclarationId;
    /** [lld] The entries of the shared member table that are methods of this trait, in the order of the declaration. */
    readonly members: List<uint32>;
    /** [lld] For each parameter of the interface: whether it stands on the method, because one class answers for several arguments. Otherwise it is a member type of the trait. */
    readonly generic: List<boolean>;
    constructor(contract: DeclarationId, members: List<uint32>, generic: List<boolean>) {
        design();
    }
}

export class Contracts {
    constructor(program: Program, requirements: Requirements, members: Members) {
        design();
    }
    count(): uint32 {
        design();
    }
    at(number: uint32): borrow<Trait, this> {
        design();
    }
    /** [lld] The trait of an interface. Null if its members are functions for all types. */
    find(contract: DeclarationId): uint32 | null {
        design();
    }
    /** [lld] The traits that the struct of this class implements. */
    implemented(type: TypeId): List<uint32> {
        design();
    }
}
