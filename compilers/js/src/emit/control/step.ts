import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Body } from "@core/bodies/body";
import { wholeSlot } from "@core/bodies/fillers";
import { sequenceForm } from "@core/bodies/function";
import { Closer, frameRequest, LoopBody, Possible, Suspend } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Compare } from "@core/operations/compute";
import { Leave, Loop, ReturnExit, Scope, Start, Yield } from "@core/operations/control";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Copy, Write } from "@core/operations/transfer";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import type { Place } from "@core/storage/place";
import { isLocal, type Slot, type SlotId } from "@core/storage/slot";
import { domainInt32, domainUInt32 } from "@names/declarations/standard";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { relationLess } from "@types/domains/operators";
import { NumberShape } from "../../layout/model/shape.js";
import { Binding } from "../../tree/binding.js";
import { Assign, type Expression, FieldValue } from "../../tree/expression.js";
import { keywordEmpty, keywordThis, TruthLiteral } from "../../tree/literal.js";
import { ClassItem, FunctionItem, Method } from "../../tree/module.js";
import { operatorAdd, operatorLess } from "../../tree/operator.js";
import { plainRoutine, Routine } from "../../tree/routine.js";
import { Constant as Local, Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import {
    binary,
    create,
    type ExpressionId,
    integer,
    member,
    object,
    reference,
    returning,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { direct, scan, unitAdvance } from "../slots/induction.js";
import { Written } from "./suspend.js";

// There is one delivery on request and no work on close. The two fields
// below must exhaust the live set published at the suspension.
function suspension(
    code: Verified,
    point: OperationId,
    limit: SlotId,
    index: SlotId | null,
    ready: SlotId | null,
): boolean {
    const starts = code.starts(point);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const id = code.at(starts, i);
        if (!is<Suspend>(code.start(id).site) || !is<Possible>(code.answer(id))) {
            continue;
        }
        const frame = code.frame(id);
        if (!frame.point.same(point) || frame.waiting !== null || frame.outstanding !== null) {
            return false;
        }
        const result = frame.ready;
        if (ready === null ? result !== null : result === null || !result.same(ready)) {
            return false;
        }
        if (frame.deliveries.count !== 1) {
            return false;
        }
        const delivery = code.delivery(code.at(frame.deliveries, 0));
        if (!delivery.kind.same(frameRequest) || !is<Possible>(code.answer(delivery.start))) {
            return false;
        }
        const close = code.answer(frame.close);
        if (!is<Possible>(close)) {
            return false;
        }
        const route = code.route(close.route);
        if (route.first !== null || !is<Closer>(route.to)) {
            return false;
        }
        let bound = false;
        let counter = false;
        for (let j: uint32 = 0; j < frame.live.count; j += 1) {
            const live = code.livePlace(code.at(frame.live, j));
            if (live.parts !== null || live.stableAddress || live.supports.count !== 0 || live.indices.count !== 0) {
                return false;
            }
            const slot = wholeSlot(code.body, live.place);
            if (slot === null) {
                return false;
            }
            if (slot.same(limit)) {
                bound = true;
            } else if (index !== null && slot.same(index)) {
                counter = true;
            } else {
                return false;
            }
        }
        return bound && (index === null || counter);
    }
    return false;
}

function less(source: Source, head: Scope, index: SlotId, limit: SlotId): boolean {
    const body: borrow<Body> = source.code.body;
    if (head.body.count !== 4) {
        return false;
    }
    const left = body.row(body.operation(head.body, 0)).operation;
    const right = body.row(body.operation(head.body, 1)).operation;
    const test = body.row(body.operation(head.body, 2)).operation;
    if (
        !is<Copy>(left) ||
        !direct(source, left.place, index) ||
        !is<Copy>(right) ||
        !direct(source, right.place, limit)
    ) {
        return false;
    }
    if (!is<Compare>(test) || !test.relation.same(relationLess)) {
        return false;
    }
    const a = test.left;
    const b = test.right;
    return is<Id<Place>>(a) && direct(source, a, left.result) && is<Id<Place>>(b) && direct(source, b, right.result);
}

function counted(source: Source, id: OperationId, loop: Loop, index: SlotId, limit: SlotId): boolean {
    const body: borrow<Body> = source.code.body;
    const guard = source.header(id);
    if (guard === null || !is<LoopBody>(guard.phase) || loop.body.count !== 2) {
        return false;
    }
    const head = body.row(body.operation(loop.body, 0)).operation;
    if (!is<Scope>(head) || !less(source, head, index, limit)) {
        return false;
    }
    const round = body.row(body.operation(loop.body, 1)).operation;
    if (!is<Scope>(round) || round.body.count !== 2) {
        return false;
    }
    const read = body.row(body.operation(round.body, 0)).operation;
    const point = body.operation(round.body, 1);
    const send = body.row(point).operation;
    if (!is<Copy>(read) || !direct(source, read.place, index) || !is<Yield>(send)) {
        return false;
    }
    const item = send.value;
    if (!is<Id<Slot>>(item) || !item.same(read.result) || !suspension(source.code, point, limit, index, item)) {
        return false;
    }
    const shape = source.layout.shapes.at(source.slot(index).type);
    if (!is<NumberShape>(shape) || (!shape.domain.same(domainInt32) && !shape.domain.same(domainUInt32))) {
        return false;
    }
    return unitAdvance(source, loop, index, shape.domain);
}

function eligible(source: Source): boolean {
    if (!source.form.same(sequenceForm) || source.code.frameRowCount() !== 2) {
        return false;
    }
    const body: borrow<Body> = source.code.body;
    if (body.inputs.count !== 1 || body.captures.count !== 0) {
        return false;
    }
    const limit = body.at(body.inputs, 0);
    if (source.addressed(limit) || source.boxed(limit)) {
        return false;
    }
    let order = new IdList<OperationRow>();
    scan(source, body.root, order);
    if (order.count() !== 4) {
        return false;
    }
    const start = order.at(0);
    if (!is<Start>(body.row(start).operation) || !suspension(source.code, start, limit, null, null)) {
        return false;
    }
    const end = body.row(order.at(3)).operation;
    if (!is<Leave>(end) || !is<ReturnExit>(end.exit)) {
        return false;
    }
    const initial = body.row(order.at(1)).operation;
    const loop = body.row(order.at(2)).operation;
    if (!is<Write>(initial) || !is<Loop>(loop)) {
        return false;
    }
    const value = initial.value;
    if (!is<Id<Constant>>(value)) {
        return false;
    }
    const zero = source.program.value(value);
    if (!is<ScalarConstant>(zero) || zero.value.bits.word3 !== 0) {
        return false;
    }
    const index = wholeSlot(body, initial.place);
    if (index === null || !isLocal(source.slot(index)) || !source.slot(index).type.same(source.slot(limit).type)) {
        return false;
    }
    return counted(source, order.at(2), loop, index, limit);
}

function answer(tree: mut<Tree>, value: ExpressionId, done: boolean): Id<Statement> {
    let fields = new IdList<FieldValue>();
    fields.append(tree.fields.add(new FieldValue("value", value)));
    const flag = tree.expressions.add(new TruthLiteral(done));
    fields.append(tree.fields.add(new FieldValue("done", flag)));
    const result = object(tree, fields);
    return tree.addStatement(new Return(result));
}

function store(tree: mut<Tree>, target: ExpressionId, value: ExpressionId): Id<Statement> {
    const set = tree.expressions.add(new Assign(target, value));
    return tree.addStatement(new Evaluate(set));
}

function advance(tree: mut<Tree>, position: ExpressionId, limit: ExpressionId): Routine {
    const binding = tree.bindings.add(new Binding("i"));
    const current = reference(tree, binding);
    const one = integer(tree, 1);
    const following = binary(tree, operatorAdd, current, one);
    let yes = new IdList<Statement>();
    yes.append(store(tree, position, following));
    yes.append(answer(tree, current, false));
    const block = tree.block(yes);
    let rows = new IdList<Statement>();
    rows.append(tree.addStatement(new Local(binding, position)));
    const more = binary(tree, operatorLess, current, limit);
    rows.append(tree.addStatement(new If(more, block, null)));
    const missing = tree.expressions.add(keywordEmpty);
    rows.append(answer(tree, missing, true));
    const none = tree.bindings.run(new IdList<Binding>());
    return new Routine(none, tree.block(rows));
}

function method(tree: mut<Tree>, name: string | null, routine: Routine): Id<Method> {
    const binding = tree.bindings.add(new Binding(name));
    return tree.methods.add(new Method(name, new FunctionItem(binding, plainRoutine, routine)));
}

function iterator(link: mut<Link>, maker: Id<Binding>, input: Id<Binding>): void {
    const self = link.tree.expressions.add(keywordThis);
    const position = member(link.tree, self, "i");
    const limit = member(link.tree, self, "limit");
    const zero = integer(link.tree, 0);
    const bound = reference(link.tree, input);
    let init = new IdList<Statement>();
    init.append(store(link.tree, position, zero));
    init.append(store(link.tree, limit, bound));
    let args = new IdList<Binding>();
    args.append(input);
    const params = link.tree.bindings.run(args);
    const constructor = new FunctionItem(maker, plainRoutine, new Routine(params, link.tree.block(init)));
    let methods = new IdList<Method>();
    const next = advance(link.tree, position, limit);
    methods.append(method(link.tree, "next", next));
    const result = link.tree.bindings.add(new Binding("value"));
    const value = reference(link.tree, result);
    let leave = new IdList<Statement>();
    leave.append(store(link.tree, position, limit));
    leave.append(answer(link.tree, value, true));
    let inputs = new IdList<Binding>();
    inputs.append(result);
    const single = link.tree.bindings.run(inputs);
    const close = new Routine(single, link.tree.block(leave));
    methods.append(method(link.tree, "return", close));
    const none = link.tree.bindings.run(new IdList<Binding>());
    const own = new Routine(none, returning(link.tree, self));
    methods.append(method(link.tree, null, own));
    const fields = link.tree.properties.run(new IdList<string>());
    const members = link.tree.methods.run(methods);
    link.item(new ClassItem(constructor, fields, members));
}

export function stepFactory(link: mut<Link>, source: Source): Written | null {
    if (!eligible(source)) {
        return null;
    }
    const maker = link.tree.bindings.add(new Binding("Steps"));
    const input = link.tree.bindings.add(new Binding("limit"));
    iterator(link, maker, input);
    const slot = source.code.body.at(source.code.body.inputs, 0);
    const name = link.tree.bindings.add(new Binding(source.name(slot)));
    let params = new IdList<Binding>();
    params.append(name);
    const bindings = link.tree.bindings.run(params);
    const callee = reference(link.tree, maker);
    let values = new IdList<Expression>();
    values.append(reference(link.tree, name));
    const built = create(link.tree, callee, values);
    return new Written(plainRoutine, new Routine(bindings, returning(link.tree, built)));
}
