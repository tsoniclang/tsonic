import { design } from "../../../design.js";
import type { OperationId } from "@core/operations/operation";
import { IdList } from "@base/identity/list";
import { type mut, type owned, type uint32 } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import { type Statement } from "../../tree/statement.js";
import { type ExpressionId } from "../frame/expression.js";
import { Frame } from "../frame/frame.js";

export class Part {
    statements: IdList<Statement>;
    values: IdList<Expression>;

    constructor(statements: owned<IdList<Statement>>, values: owned<IdList<Expression>>) {
        design();
    }
}

export class Alternative {
    readonly id: OperationId;
    readonly test: ExpressionId;
    yes: Part;
    readonly mark: uint32;
    readonly cases: uint32;

    constructor(id: OperationId, test: ExpressionId, yes: owned<Part>, mark: uint32, cases: uint32) {
        design();
    }
}

export function ended(frame: mut<Frame>): Part {
    design();
}

export function delivered(frame: mut<Frame>, body: mut<Part>, bindings: uint32): IdList<Expression> {
    design();
}

export function merge(frame: mut<Frame>, test: ExpressionId, yes: mut<Part>, no: mut<Part>, cases: uint32): void {
    design();
}
