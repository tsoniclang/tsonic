/** [lld]
 * The policy structs of the program: one for each closed type and one for each generic form whose
 * requirements take a policy. Read them from the suppliers that shared recorded. A closed type that only
 * ends, copies and compares has PlainItems or StoredItems of the runtime. Otherwise it has one generated
 * struct with all members asked of it, which calls the function that the program selected for each member.
 * A move-only type has no Copy. A closed term of a caller and the same term in a generic body name one struct.
 * Members stand in the order of their needs. No application adds a member to the form of another.
 */
import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { ImplicitlyCopyable, borrow } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Requirements } from "@program/targets/needs/carry";
import type { RequirementId } from "@program/targets/needs/need";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";
import type { Heads } from "./heads.js";

export class PolicyMember implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    /** [lld] The function that answers. Null where the policy does the work itself, as for an operator. */
    readonly answer: InstanceId | null;
    constructor(requirement: RequirementId, answer: InstanceId | null) {
        design();
    }
}

export class Policies {
    constructor(program: Program, selected: Selection, requirements: Requirements, heads: Heads) {
        design();
    }
    /** [lld] Empty if the policy of the runtime is enough. */
    members(type: TypeId): borrow<PolicyMember[], this> {
        design();
    }
    /** [lld] The generic forms with one policy struct for all their applications. */
    forms(): borrow<TypeId[], this> {
        design();
    }
}
