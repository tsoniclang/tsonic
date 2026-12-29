import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import { chain, type Chain, type Branch } from "@program/reads/chain";
import { ScalarConstant } from "@core/storage/constant";
import { tagged, armTag } from "../../layout/union.js";
import { Type } from "../../tree/type.js";
import { constantOperand } from "../values/constant.js";
import { LoopStep } from "@core/bodies/release";
import { Choose, Scope } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { guard } from "@program/reads/guard";
import { ArmTest, Literal, localLiteral, type Expression } from "../../tree/expression.js";
import { predicate } from "../slots/placement.js";
import type { Plan } from "../slots/plan.js";

export function known(value: Expression): boolean | null {
    if (is<Literal>(value) && value.type.keyword === "bool") {
        return value.bits.word3 !== 0;
    }
    if (is<ArmTest>(value) && value.tags.len() === 0) {
        return false;
    }
    return null;
}

class Header {
    readonly after: boolean;
    readonly test: Expression;
    constructor(after: boolean, test: owned<Expression>) {
        this.after = after;
        this.test = move(test);
    }
}

// Even a valid shared guard needs a single expression in C#. If any
// operation still has its own statement retain the entire original scope.
export function condition(plan: Plan, id: OperationId): Header | null {
    const header = guard(plan.code, plan.nesting, id);
    if (header === null) {
        return null;
    }
    const scope = plan.code.body.row(header.scope).operation;
    const choice = plan.code.body.row(header.choice).operation;
    if (!is<Scope>(scope) || !is<Choose>(choice)) {
        return null;
    }
    for (let i: uint32 = 0; i + 1 < scope.body.count; i += 1) {
        const op = plan.code.body.operation(scope.body, i);
        if (!plan.placement.inside.contains(op.position) && !plan.nesting.spares(op)) {
            return null;
        }
    }
    const test = predicate(plan, header.choice, choice);
    if (test === null || known(test) !== null) {
        return null;
    }
    return new Header(is<LoopStep>(header.phase), move(test));
}

// Text has different CLR case rules. A narrowed, untagged view has no
// discriminant to read. Keep both in their ordinary checked branches.
export function cases(plan: Plan, id: OperationId): Chain | null {
    const first = plan.placement.tests.get(id.position);
    if (first === null) {
        return null;
    }
    const choices = chain(plan.program, plan.code, plan.nesting, id);
    if (choices === null || !choices.at(0).test.same(first)) {
        return null;
    }
    for (let i: uint32 = 0; i < choices.count(); i += 1) {
        const item = choices.at(i);
        const key = item.key;
        if (is<Id<TypeRow>>(key)) {
            if (!tagged(plan.program, plan.code.body.place(item.value).type)) {
                return null;
            }
        } else if (!is<ScalarConstant>(plan.program.value(key))) {
            return null;
        }
    }
    return move(choices);
}

export function caseValue(plan: Plan, item: Branch): Literal {
    const key = item.key;
    if (is<Id<TypeRow>>(key)) {
        return localLiteral(new Type("uint"), 0, armTag(plan.program, key));
    }
    const value = constantOperand(plan.shapes, key);
    if (!is<Literal>(value)) {
        throw new Error("Expected scalar switch key");
    }
    return value;
}
