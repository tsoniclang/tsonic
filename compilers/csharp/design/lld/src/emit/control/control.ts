import { design } from "../../../design.js";
import { type Chain, type Branch } from "@program/reads/chain";
import type { OperationId } from "@core/operations/operation";
import { Literal, type Expression } from "../../tree/expression.js";
import type { Plan } from "../slots/plan.js";

export function known(value: Expression): boolean | null {
    design();
}

class Header {
    readonly after: boolean;
    readonly test: Expression;
    constructor(after: boolean, test: owned<Expression>) {
        design();
    }
}

export function condition(plan: Plan, id: OperationId): Header | null {
    design();
}

export function cases(plan: Plan, id: OperationId): Chain | null {
    design();
}

export function caseValue(plan: Plan, item: Branch): Literal {
    design();
}
