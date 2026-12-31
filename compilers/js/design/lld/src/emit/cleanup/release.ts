import type { InstanceId } from "@core/storage/key";
import { design } from "../../../design.js";
import { Closed } from "../frame/closed.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Cleanup } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { type Expression } from "../../tree/expression.js";
import { type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export class Chain {
    constructor() {
        design();
    }

    add(this: mut<Chain>, tree: mut<Tree>, statement: Statement, throws: boolean): void {
        design();
    }

    include(this: mut<Chain>, statement: Id<Statement>, throws: boolean): void {
        design();
    }

    finish(tree: mut<Tree>): IdList<Statement> {
        design();
    }
}

export function cleanupOf(program: Program, type: TypeId): Cleanup {
    design();
}

export function method(tree: mut<Tree>, value: ExpressionId, name: string): ExpressionId {
    design();
}

export function executorInput(link: mut<Link>, types: Closed, inputs: mut<IdList<Expression>>): void {
    design();
}

export function endAction(link: mut<Link>, types: Closed, type: TypeId): ExpressionId {
    design();
}

/** [lld] End the environment of a consumed function value after its body, through the release function of its type, which tests the hidden `release`. Shared plans no end for the type itself. */
export function environmentEnd(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] At a direct end, project the only active field through each nonrecursive, hook-free object. Stop at any other shape, multiple active parts, hook, or recursive group. Evaluate the input once. Apply this to direct ends inside queued steps too, including block storage. */
export function released(link: mut<Link>, types: Closed, start: TypeId, input: ExpressionId): ExpressionId {
    design();
}

/** [lld] Select free itself for block storage and a named helper for other nonempty releases. */
export function releaser(link: mut<Link>, program: Program, layout: Layout, type: TypeId): ExpressionId {
    design();
}

/** [lld] For a selected hook method, invoke it on the exact value, appending the executor when required. Use it directly when no part needs an end. A composite release calls the same method before the parts. */
export function hookMethod(link: mut<Link>, types: Closed, hook: InstanceId, value: ExpressionId): ExpressionId {
    design();
}
