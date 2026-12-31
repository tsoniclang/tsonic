import { IdList } from "@base/identity/list";
import type { TypeId } from "@types/rows/type-rows";
import { type ImplicitlyCopyable, is, move, type mut } from "@platform/core";
import { ArrayShape, ListShape, SliceShape } from "../../layout/model/shape.js";
import { runtimeBounds, runtimeCheckPart, runtimeExchange } from "../../runtime/catalog.js";
import { Assign, Element, type Expression, FieldValue } from "../../tree/expression.js";
import {
    operatorAdd,
    operatorGreaterEqual,
    operatorNotEqual,
    operatorOr,
    operatorSubtract,
} from "../../tree/operator.js";
import { Evaluate, If } from "../../tree/statement.js";
import { binary, type ExpressionId, integer, member, object } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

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
    check(frame: mut<Frame>, from: ExpressionId, to: ExpressionId, faultName: string): void {
        let inputs = new IdList<Expression>();
        inputs.append(this.count);
        inputs.append(from);
        inputs.append(to);
        frame.appendOperation(inputs, faultName);
        const checked = frame.link.invoke(runtimeCheckPart, inputs);
        const id = frame.link.tree.addStatement(new Evaluate(checked));
        frame.link.tree.check(id);
        frame.include(id);
    }

    private plain(frame: Frame, value: ExpressionId): boolean {
        return frame.link.tree.isName(value) || frame.link.tree.repeatable(value);
    }

    private swap(frame: mut<Frame>, first: ExpressionId, second: ExpressionId, faultName: string): void {
        const left = binary(frame.link.tree, operatorGreaterEqual, first, this.count);
        const right = binary(frame.link.tree, operatorGreaterEqual, second, this.count);
        const outside = binary(frame.link.tree, operatorOr, left, right);
        frame.fault(outside, runtimeBounds, faultName);
        const distinct = binary(frame.link.tree, operatorNotEqual, first, second);
        frame.enter();
        const a = frame.link.tree.addExpression(new Element(this.data, first));
        const b = frame.link.tree.addExpression(new Element(this.data, second));
        const kept = frame.keep(a, "slice");
        const put = frame.link.tree.addExpression(new Assign(a, b));
        frame.statement(new Evaluate(put));
        const back = frame.link.tree.addExpression(new Assign(b, kept));
        frame.statement(new Evaluate(back));
        const writes = frame.leave();
        const block = frame.link.tree.block(writes);
        frame.statement(new If(distinct, block, null));
    }

    // Two elements change places. Fails if one of them is not there.
    exchange(frame: mut<Frame>, first: ExpressionId, second: ExpressionId, faultName: string): ExpressionId | null {
        if (
            this.start === null &&
            frame.link.tree.isName(this.data) &&
            this.plain(frame, first) &&
            this.plain(frame, second)
        ) {
            this.swap(frame, first, second, faultName);
            return null;
        }
        const start = this.start ?? integer(frame.link.tree, 0);
        let inputs = new IdList<Expression>();
        inputs.append(this.data);
        inputs.append(start);
        inputs.append(this.count);
        inputs.append(first);
        inputs.append(second);
        frame.appendOperation(inputs, faultName);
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
    faultName: string,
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
    if (inputs.count() === 2) {
        const zero = integer(frame.link.tree, 0);
        whole.check(frame, zero, from, faultName);
        return whole.after(frame, from, null);
    }
    whole.check(frame, from, inputs.at(2), faultName);
    return whole.after(frame, from, inputs.at(2));
}
