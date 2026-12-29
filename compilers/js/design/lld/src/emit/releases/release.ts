import { design } from "../../../design.js";
import { Closed } from "../frame/closed.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Release } from "@core/bodies/release";
import { Cleanup } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { type Expression } from "../../tree/expression.js";
import { type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";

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

export function released(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function releaser(link: mut<Link>, program: Program, layout: Layout, type: TypeId): ExpressionId {
    design();
}

export function release(frame: mut<Frame>, source: Source, step: Release, fails: boolean, closing: boolean): Statement {
    design();
}
