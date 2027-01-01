/** [lld] Compare interface declaration identity, fixed arguments, associated names and projected native member effects across distinct enclosing binders. Do not require an identical source variable across unrelated routines. */
/** [lld] Project the declared contract parameters at the open requirement, each matched to the enclosing formal before substitution. A varying argument obtains one associated name on its receiver. Keep positions, witnesses and types in separate maps. Preserve the identity of a fixed argument even if another position sometimes equals it. Check incompatible projections before accepting a common caller. Share a trait only under identical member and associated constraints. */
/** [lld] Every retained requirement has a native trait and method. Its signature comes from the open member, so parameters and results can be of any type: inputs as ReadOf or Pointer, results by value. The name is the one of the declaration, and a class whose method is spelled otherwise conforms by a method that forwards to it. A requirement whose witness needs the executor belongs to limitExecutor. */
/** [lld] Project requirements by final caller, formal and contract. Reuse a projection with the same member identities and effects. Add conformance once per actual receiver. A fixed receiver needs no new bound. */
import { design } from "../../design.js";
import type { PairIndex } from "@base/identity/pair-index";
import type { IdList } from "@base/identity/list";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { Layout } from "./layout.js";

import type { InstanceId, InstanceKey, RequirementKey } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import type { uint32, mut, ImplicitlyCopyable } from "@platform/core";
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
    same(program: Program, source: Definitions, groups: Representatives, other: Projection): boolean {
        design();
    }
}

export class Contracts {
    traits: List<Projection>;
    constructor(program: Program, layout: Layout, source: Definitions, groups: Representatives, positions: PairIndex) {
        design();
    }

    association(first: InstanceId, position: uint32): Association | null {
        design();
    }
    resolved(type: TypeId, name: string): TypeId {
        design();
    }
    refine(this: mut<Contracts>, groups: Representatives, keys: mut<Uint32Vector>): boolean {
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

export function available(
    program: Program,
    layout: Layout,
    source: Definitions,
    id: InstanceId,
    witnesses: Uint32Vector,
): boolean {
    design();
}
