import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { TypeId } from "@types/rows/type-rows";
import { type ImplicitlyCopyable, type mut } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import { type ExpressionId } from "../frame/expression.js";
import type { FaultSite, Frame } from "../frame/frame.js";
import { type Source } from "../frame/source.js";

export function countOf(frame: mut<Frame>, source: Source, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export class Whole implements ImplicitlyCopyable {
    constructor(frame: mut<Frame>, source: Source, type: TypeId, value: ExpressionId) {
        design();
    }

    check(frame: mut<Frame>, from: ExpressionId, to: ExpressionId, site: FaultSite): void {
        design();
    }

    exchange(frame: mut<Frame>, first: ExpressionId, second: ExpressionId, site: FaultSite): ExpressionId | null {
        design();
    }

    behind(frame: mut<Frame>, list: ExpressionId): IdList<Expression> {
        design();
    }

    before(frame: mut<Frame>, count: ExpressionId): ExpressionId {
        design();
    }

    after(frame: mut<Frame>, from: ExpressionId, to: ExpressionId | null): ExpressionId {
        design();
    }

    all(frame: mut<Frame>): ExpressionId {
        design();
    }
}

/** [lld] Form the view at the selected machine call from prepared inputs and its own check. */
export function sliceOf(
    frame: mut<Frame>,
    source: Source,
    site: FaultSite,
    type: TypeId,
    inputs: IdList<Expression>,
): ExpressionId {
    design();
}
