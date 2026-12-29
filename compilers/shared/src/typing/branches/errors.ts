import { IdList } from "../../base/identity/list.js";
import { is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Reports } from "../../diagnostics/reports.js";
import { kindError, kindString, insideAt } from "../../types/domains/domains.js";
import { builtInsert, builtResize } from "../../types/builtins/operations.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import {
    Awaiting,
    BoundCalculation,
    Calculation,
    Conversion,
    DirectCall,
    Element,
    ErrorValue,
    type ExpressionId,
    Faulty,
    type Meaning,
    ResourceCall,
    OpenCalculation,
    Transfer,
    ValueCall,
} from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import { uncertain } from "./releases.js";
import { Grant } from "../places/transfers.js";

export function errorType(context: mut<Context>): TypeId {
    return context.headers.editTypes().library(kindError, new IdList<TypeRow>());
}

// Each call is taken as one that can fail. Verify knows the bodies and is more exact.
export function canFail(context: mut<Context>, meaning: Meaning): boolean {
    if (is<ValueCall | Awaiting>(meaning)) {
        return true;
    }
    if (is<Transfer>(meaning)) {
        return !meaning.moving;
    }
    // The contract of an external operation says it. See `performed`.
    if (is<DirectCall>(meaning)) {
        return meaning.target.header.external === null;
    }
    if (is<ResourceCall>(meaning)) {
        const operation = meaning.operation;
        // Core checks the position before the call.
        if (operation.fails(meaning.count) || operation.same(builtInsert) || operation.same(builtResize)) {
            return true;
        }
        if (!operation.effect.elements.releases) {
            return false;
        }
        const types = context.headers.types();
        const at = insideAt(types.kind(meaning.type));
        if (at === null) {
            return false;
        }
        const inside = types.argument(meaning.type, at);
        return uncertain(context, inside);
    }
    if (is<Element>(meaning)) {
        return meaning.bound !== null;
    }
    if (is<BoundCalculation>(meaning)) {
        return true;
    }
    if (is<Calculation>(meaning)) {
        return meaning.fails;
    }
    if (is<OpenCalculation>(meaning)) {
        return meaning.fails;
    }
    return is<Conversion>(meaning) && meaning.fails;
}

// `new Error(text)`.
export class NewError implements ImplicitlyCopyable {
    readonly input: Destination;
    private readonly type: TypeId;

    private constructor(input: Destination, type: TypeId) {
        this.input = input;
        this.type = type;
    }

    static select(context: mut<Context>): NewError {
        const type = errorType(context);
        return new NewError(Destination.builtIn(context.headers.types().existingPrimitive(kindString)), type);
    }

    apply(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const value = rows.expressions.at(id);
        const input = this.input;
        if (
            is<Faulty>(value.meaning) ||
            !input.fits(context, rows, value.node, value, reports) ||
            !Grant.binding(ownedPassing, input.type).accepts(context, rows, value, reports)
        ) {
            return null;
        }
        return rows.expression(node, this.type, new ErrorValue(id, false));
    }
}
