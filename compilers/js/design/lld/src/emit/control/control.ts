import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { LoopId } from "@core/storage/marks";
import { Loop } from "@core/operations/control";
import type { Source } from "../frame/source.js";
import type { Homes } from "../slots/homes.js";
import { type mut, type uint32 } from "@platform/core";
import { Label } from "../../tree/binding.js";
import { Break, Continue, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

export function negated(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    design();
}

export function choice(tree: mut<Tree>, test: ExpressionId, yes: ExpressionId, no: ExpressionId): ExpressionId {
    design();
}

export function branch(
    frame: mut<Frame>,
    test: ExpressionId,
    yes: IdList<Statement>,
    no: IdList<Statement>,
    count: uint32,
): void {
    design();
}

export class Loops {
    constructor(count: uint32) {
        design();
    }

    enter(this: mut<Loops>, loop: LoopId): void {
        design();
    }
    leave(this: mut<Loops>): void {
        design();
    }

    separate(this: mut<Loops>, tree: mut<Tree>, loop: LoopId): Id<Label> {
        design();
    }

    label(loop: LoopId): Id<Label> | null {
        design();
    }

    leaving(this: mut<Loops>, tree: mut<Tree>, loop: LoopId): Break {
        design();
    }

    next(this: mut<Loops>, tree: mut<Tree>, loop: LoopId): Break | Continue {
        design();
    }
}

export function stepValue(tree: mut<Tree>, step: IdList<Statement>): ExpressionId | null {
    design();
}

export function headTest(tree: mut<Tree>, body: IdList<Statement>): ExpressionId | null {
    design();
}

export function afterTest(body: IdList<Statement>): IdList<Statement> {
    design();
}

export function doWhile(frame: mut<Frame>, label: Id<Label> | null, body: IdList<Statement>, test: ExpressionId): void {
    design();
}

export function separated(
    tree: mut<Tree>,
    label: Id<Label>,
    body: IdList<Statement>,
    step: IdList<Statement>,
): IdList<Statement> {
    design();
}

export function unitCounter(source: Source, homes: Homes, loop: Loop): boolean {
    design();
}

export function countedStep(tree: mut<Tree>, test: ExpressionId, step: ExpressionId): ExpressionId {
    design();
}
