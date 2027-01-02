import type { NeedId } from "@program/targets/needs/need";
import type { Requirements } from "@program/targets/needs/carry";
import type { Groups } from "@program/targets/needs/groups";
/** [lld] Compare interface declaration identity, fixed arguments, associated names and projected native member effects across distinct enclosing binders. Do not require an identical source variable across unrelated routines. */
/** [lld] Project the declared contract parameters at the open requirement, each matched to the enclosing formal before substitution. A varying argument obtains one associated name on its receiver. Keep positions, witnesses and types in separate maps. Preserve the identity of a fixed argument even if another position sometimes equals it. Check incompatible projections before accepting a common caller. Share a trait only under identical member and associated constraints. */
/** [lld]
 * Apply the native member contract to every declared implementation, whether used or unused.
 * Preserve associated projections, method-local arguments, receiver and input access, stored and returned origins,
 * error, executor, waiting and cleanup. Test name resolution and conformance for the actual projected signature.
 * Method placement alone gives no answer. Consume final requirements for emitted traits and supplied operands.
 * The ordered entries come from shared. There is no separate loop over reachable witnesses or callers.
 */
/** [lld] Project requirements by final caller, formal and contract. Reuse a projection with the same member identities and effects. Add conformance once per actual receiver. A fixed receiver needs no new bound. */
import { design } from "../../design.js";
import type { PairIndex } from "@base/identity/pair-index";
import type { IdList } from "@base/identity/list";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Layout } from "./layout.js";

import type { InstanceId, InstanceKey, RequirementKey } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import type { uint32, mut, owned, ImplicitlyCopyable } from "@platform/core";
export class Association implements ImplicitlyCopyable {
    readonly source: TypeId;
    readonly actual: TypeId;
    readonly position: uint32;
    readonly receiver: uint32;
    readonly name: string;
    constructor(source: TypeId, actual: TypeId, position: uint32, receiver: uint32, name: string) {
        design();
    }
}

export class Projection {
    associated: List<Association>;
    readonly contract: TypeId;
    readonly owner: TypeId;
    keys: List<RequirementKey>;
    methods: IdList<InstanceKey>;
    bounds: PairIndex;
    constructor(key: RequirementKey) {
        design();
    }
    /** [lld] One more requirement of the contract with the method that answers it. Each member is there once. */
    add(this: mut<Projection>, key: RequirementKey, method: InstanceId): void {
        design();
    }
    same(program: Program, source: Definitions, groups: Groups, other: Projection): boolean {
        design();
    }
}

/** [lld]
 * One native function for one member that every type of a range answers, by design/hld/01a-generic-answers.md.
 * Its answers are the combinations of closed types that the program asks for, in the order of the types,
 * without own receivers: those answer through the trait in the first branch. No such answer: no function.
 * Every combination that a call can pass is in the list. Check this against the calls before writing it.
 * A type that is asked adds one answer and changes no body that calls the function.
 */
export class EveryType {
    readonly need: NeedId;
    readonly trait: uint32 | null;
    readonly name: string;
    answers: List<TypeAnswer>;
    constructor(need: NeedId, trait: uint32 | null, name: string, answers: owned<List<TypeAnswer>>) {
        design();
    }
}
export class TypeAnswer {
    /** [lld] One type for each parameter of the signature, in its order. */
    readonly types: List<TypeId>;
    /** [lld] Null where the answer is no function of the program: the number of a type or a native operation. */
    readonly method: InstanceId | null;
    /** [lld] Whether the edge of this answer can fail. Each answer keeps its own. */
    readonly fails: boolean;
    constructor(types: owned<List<TypeId>>, method: InstanceId | null, fails: boolean) {
        design();
    }
}

export class Contracts {
    traits: List<Projection>;
    functions: List<EveryType>;
    operands: Operations;
    constructor(program: Program, layout: Layout, requirements: Requirements, groups: Groups, positions: PairIndex) {
        design();
    }

    association(first: InstanceId, position: uint32): Association | null {
        design();
    }
    resolved(type: TypeId, name: string): TypeId {
        design();
    }
    /** [lld] A requirement is keyed by the routine representative and the full parameter position. A method's own positions follow its receiver parameters, including positions omitted from the native signature. */
    required(routine: InstanceId, position: uint32, trait: uint32): boolean {
        design();
    }
    /** [lld] Ask once for every trait at this full position. A bounded input that does not escape is the witness itself. */
    bounded(routine: InstanceId, position: uint32): boolean {
        design();
    }
    implementsTrait(type: TypeId, trait: uint32): boolean {
        design();
    }
}

export class Operation implements ImplicitlyCopyable {
    readonly declared: TypeId;
    readonly position: uint32;
    readonly key: RequirementKey;
    readonly method: InstanceId;
    constructor(declared: TypeId, position: uint32, key: RequirementKey, method: InstanceId) {
        design();
    }
}
/** [lld] Project the final requirements once. Keep the exact operand for each occurrence. A call with an open argument supplies the position assigned by shared. */
export class Operations {
    constructor(program: Program, requirements: Requirements) {
        design();
    }
    count(id: InstanceId): uint32 {
        design();
    }
    at(id: InstanceId, index: uint32): Operation {
        design();
    }
    find(id: InstanceId, declared: TypeId, key: RequirementKey): uint32 | null {
        design();
    }
    uses(id: InstanceId, position: uint32): boolean {
        design();
    }
    add(this: mut<Operations>, id: InstanceId, row: Operation): boolean {
        design();
    }
    same(program: Program, layout: Layout, id: InstanceId, first: InstanceId): boolean {
        design();
    }
}
