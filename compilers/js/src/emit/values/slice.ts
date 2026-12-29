import { IdList } from "@base/identity/list";
import type { OperationId } from "@core/operations/operation";
import type { TypeId } from "@types/rows/type-rows";
import { type ImplicitlyCopyable, is, move, type mut } from "@platform/core";
import { ArrayShape, ListShape, SliceShape } from "../../layout/model/shape.js";
import { runtimeBounds, runtimeCheckPart, runtimeExchange } from "../../runtime/catalog.js";
import { Assign, Element, type Expression, FieldValue, Reference } from "../../tree/expression.js";
import {
    operatorAdd,
    operatorGreaterEqual,
    operatorNotEqual,
    operatorOr,
    operatorSubtract,
} from "../../tree/operator.js";
import { Evaluate, If } from "../../tree/statement.js";
import { binary, type ExpressionId, integer, member, object } from "../frame/expression.js";
import type { FaultSite, Frame } from "../frame/frame.js";
import { faultSite, type Source } from "../frame/source.js";

// The number of elements of an array, a list or a slice.
export function countOf(frame: mut<Frame>, source: Source, type: TypeId, value: ExpressionId): ExpressionId {
    const shape = source.layout.shapes.at(type);
    if (is<ArrayShape>(shape)) {
        return integer(frame.link.tree, shape.length);
    }
    const named = is<SliceShape>(shape) || (is<ListShape>(shape) && shape.packed);
    return member(frame.link.tree, value, named ? "count" : "length");
}

function view(frame: mut<Frame>, data: ExpressionId, start: ExpressionId, count: ExpressionId): ExpressionId {
    let fields = new IdList<FieldValue>();
    fields.append(frame.link.tree.fields.add(new FieldValue("data", data)));
    fields.append(frame.link.tree.fields.add(new FieldValue("start", start)));
    fields.append(frame.link.tree.fields.add(new FieldValue("count", count)));
    return object(frame.link.tree, fields);
}

// The elements of an array, a list or a slice. They are in `data` from `start` on, or from its beginning if that is null.
// The value is a name already.
export class Whole implements ImplicitlyCopyable {
    private readonly data: ExpressionId;
    private readonly start: ExpressionId | null;
    private readonly count: ExpressionId;

    constructor(frame: mut<Frame>, source: Source, type: TypeId, value: ExpressionId) {
        const shape = source.layout.shapes.at(type);
        const sliced = is<SliceShape>(shape);
        this.data = sliced || (is<ListShape>(shape) && shape.packed) ? member(frame.link.tree, value, "data") : value;
        this.start = sliced ? member(frame.link.tree, value, "start") : null;
        this.count = countOf(frame, source, type, value);
    }

    // Fails if a part from one position up to the other is not inside.
    check(frame: mut<Frame>, from: ExpressionId, to: ExpressionId, site: FaultSite): void {
        let inputs = new IdList<Expression>();
        inputs.append(this.count);
        inputs.append(from);
        inputs.append(to);
        frame.locate(inputs, site);
        const checked = frame.link.invoke(runtimeCheckPart, inputs);
        frame.statement(new Evaluate(checked));
    }

    private plain(frame: Frame, value: ExpressionId): boolean {
        return is<Reference>(frame.link.tree.expressions.at(value)) || frame.stable(value);
    }

    private swap(frame: mut<Frame>, first: ExpressionId, second: ExpressionId, site: FaultSite): void {
        const left = binary(frame.link.tree, operatorGreaterEqual, first, this.count);
        const right = binary(frame.link.tree, operatorGreaterEqual, second, this.count);
        const outside = binary(frame.link.tree, operatorOr, left, right);
        frame.fault(outside, runtimeBounds, site);
        const distinct = binary(frame.link.tree, operatorNotEqual, first, second);
        frame.enter();
        const a = frame.link.tree.expressions.add(new Element(this.data, first));
        const b = frame.link.tree.expressions.add(new Element(this.data, second));
        const kept = frame.keep(a, null);
        const put = frame.link.tree.expressions.add(new Assign(a, b));
        frame.statement(new Evaluate(put));
        const back = frame.link.tree.expressions.add(new Assign(b, kept));
        frame.statement(new Evaluate(back));
        const writes = frame.leave();
        const block = frame.link.tree.block(writes);
        frame.statement(new If(distinct, block, null));
    }

    // Two elements change places. Fails if one of them is not there.
    exchange(frame: mut<Frame>, first: ExpressionId, second: ExpressionId, site: FaultSite): ExpressionId | null {
        if (
            this.start === null &&
            is<Reference>(frame.link.tree.expressions.at(this.data)) &&
            this.plain(frame, first) &&
            this.plain(frame, second)
        ) {
            this.swap(frame, first, second, site);
            return null;
        }
        const start = this.start ?? integer(frame.link.tree, 0);
        let inputs = new IdList<Expression>();
        inputs.append(this.data);
        inputs.append(start);
        inputs.append(this.count);
        inputs.append(first);
        inputs.append(second);
        frame.locate(inputs, site);
        return frame.link.invoke(runtimeExchange, inputs);
    }

    // A list and all elements, as a function takes them that puts them behind the last one.
    behind(frame: mut<Frame>, list: ExpressionId): IdList<Expression> {
        let inputs = new IdList<Expression>();
        inputs.append(list);
        inputs.append(this.data);
        inputs.append(this.start ?? integer(frame.link.tree, 0));
        inputs.append(this.count);
        return move(inputs);
    }

    // The first elements.
    before(frame: mut<Frame>, count: ExpressionId): ExpressionId {
        const start = this.start ?? integer(frame.link.tree, 0);
        return view(frame, this.data, start, count);
    }

    // The elements from one position up to the other. Without it, up to the end.
    after(frame: mut<Frame>, from: ExpressionId, to: ExpressionId | null): ExpressionId {
        const base = this.start;
        const start = base === null ? from : binary(frame.link.tree, operatorAdd, base, from);
        const left = binary(frame.link.tree, operatorSubtract, to ?? this.count, from);
        return view(frame, this.data, start, left);
    }

    all(frame: mut<Frame>): ExpressionId {
        return this.before(frame, this.count);
    }
}

// The whole, or the part from the second input up to the third one. The inputs are names already.
export function sliceOf(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    type: TypeId,
    inputs: IdList<Expression>,
): ExpressionId {
    const value = inputs.at(0);
    if (inputs.count() === 1 && is<SliceShape>(source.layout.shapes.at(type))) {
        return value;
    }
    const whole = new Whole(frame, source, type, value);
    if (inputs.count() === 1) {
        return whole.all(frame);
    }
    const from = inputs.at(1);
    const site = faultSite(source, id, "Slice");
    if (inputs.count() === 2) {
        const zero = integer(frame.link.tree, 0);
        whole.check(frame, zero, from, site);
        return whole.after(frame, from, null);
    }
    whole.check(frame, from, inputs.at(2), site);
    return whole.after(frame, from, inputs.at(2));
}
