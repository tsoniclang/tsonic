import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { type Dependence } from "@program/targets/parameters/dependence";
import type { Selection } from "@program/targets/publication/select";
import { type TypeId } from "@types/rows/type-rows";
import type { AppliedPolicies } from "./applied.js";

/** [lld] The parameters whose policies have a member beside copy and end, closed over the calls that pass them on. Only a parameter, a closed type or a class of AppliedPolicies may be given to one. */
export class Asking {
    policies: AppliedPolicies;

    constructor(program: Program, selected: Selection, source: Definitions, policies: owned<AppliedPolicies>) {
        design();
    }

    choose(
        this: mut<Asking>,
        program: Program,
        selected: Selection,
        source: Definitions,
        dependence: Dependence,
    ): boolean {
        design();
    }

    refuses(program: Program, declaration: uint32, position: uint32, actual: TypeId): boolean {
        design();
    }

    call(program: Program, target: Id<InstanceKey>, key: InstanceKey): boolean {
        design();
    }
}
