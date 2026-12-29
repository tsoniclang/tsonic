import { retained } from "../adapters/roots.js";
import { useTake } from "@core/bodies/verified";
import { readSlot } from "./access.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Call } from "@core/operations/call";
import { CallableConstant, type Constant } from "@core/storage/constant";
import type { OperationId } from "@core/operations/operation";
import type { Operand, Taken } from "@core/storage/place";
import { constantSlot, isLoop, isTemporary, type SlotId, SlotUse } from "@core/storage/slot";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { runtimeForget, runtimeLend, type RuntimeName } from "../../runtime/catalog.js";
import { scalar } from "../../layout/union.js";
import { Binding } from "../../tree/binding.js";
import {
    Choice,
    type Expression,
    Invoke,
    ListLiteral,
    Load,
    Member,
    Reference,
    Subscript,
    Take,
} from "../../tree/expression.js";
import { Intrinsic, intrinsicString } from "../../tree/intrinsic.js";
import { Assign, Evaluate, Inferred, Variable } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";
import { requireLoanType, requirePlace, runtimeCall } from "../adapters/apply.js";
import { constantLoan, constantOperand } from "../values/constant.js";
import { type ExpressionId, invoke, load, method0, method1, reference } from "../frame/expression.js";
import { behind, type Frame, heldAs, heldRead, heldValue, holding, Open, Result } from "../frame/frame.js";
import { movedOut, onward, still } from "./moved.js";
import { placeValue, slotValue } from "../values/place.js";
import type { Source } from "../frame/source.js";
import { fixedSlot } from "../types/fixed.js";
import { contentType } from "../types/typing.js";
import type { Variables } from "./variable.js";

// What an operation reads.
export function operand(frame: mut<Frame>, source: Source, value: Operand): ExpressionId {
    return is<Id<Constant>>(value)
        ? constantOperand(frame.link, source.program, value)
        : placeValue(frame, source, value);
}

// The owner in a slot, which is empty afterwards. A loan can be used again.
export function whole(frame: mut<Frame>, source: Source, slot: SlotId): ExpressionId {
    const row = source.slot(slot);
    if (!row.content.owned()) {
        return slotValue(frame, source, slot);
    }
    if (source.nested(slot)) {
        const value = frame.next();
        return onward(frame.link, row.type, value);
    }
    const space = frame.space(slot);
    if (space !== null) {
        return method0(frame.link.tree, space, "take");
    }
    const variable = frame.variable(slot);
    return movedOut(frame.link, row.type, variable);
}

// What an operation only looks at, though the program gives it away. Its owner ends there by itself.
export function seen(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    if (is<Id<Constant>>(value) || !source.slot(value).content.owned() || frame.space(value) !== null) {
        return taken(frame, source, value);
    }
    if (!source.nested(value)) {
        return frame.variable(value);
    }
    // An explicit move can put a transfer on the nested expression. Mojo borrows its place here.
    const given = frame.next();
    const row = frame.link.tree.expressions.at(given);
    return is<Take>(row) ? row.place : given;
}

// What an operation takes over, or a loan that it gets.
export function taken(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    return is<Id<Constant>>(value) ? constantOperand(frame.link, source.program, value) : whole(frame, source, value);
}

// A verified operand together with the way its destination receives it.
// A callable type, a signature and a projected place supply these facts independently.
export class Argument implements ImplicitlyCopyable {
    readonly value: Taken;
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(value: Taken, type: TypeId, content: PassingMode) {
        this.value = value;
        this.type = type;
        this.content = content;
    }
}

// The value or place to store, before the destination takes its address.
export function forStorage(
    frame: mut<Frame>,
    source: Source,
    target: Argument,
    destination: SlotId | null,
): ExpressionId {
    const value = target.value;
    const type = target.type;
    const content = target.content;
    if (content.owned()) {
        return taken(frame, source, value);
    }
    if (is<Id<Constant>>(value)) {
        const confined =
            destination !== null &&
            source.layout.bits.confined(source.layout.selected.loans.nodes.slot(source.body, destination));
        return constantLoan(frame, source.program, value, type, confined);
    }
    if (!heldAs(frame.link, type, content).same(heldValue)) {
        requireLoanType(frame.link, source.slot(value).type, type);
    }
    return whole(frame, source, value);
}

// What a place that stores it gets, such as a field: a pointer for a loan of this form.
export function stored(
    frame: mut<Frame>,
    source: Source,
    value: Taken,
    type: TypeId,
    content: PassingMode,
): ExpressionId {
    const given = forStorage(frame, source, new Argument(value, type, content), null);
    const held = heldAs(frame.link, type, content);
    return holding(frame.link, given, held);
}

// The input of a call: the place itself for a loan that is a pointer everywhere else.
export function passed(frame: mut<Frame>, source: Source, target: Argument, confined: boolean): ExpressionId {
    const value = target.value;
    const type = target.type;
    const content = target.content;
    if (is<Id<Constant>>(value)) {
        return content.owned()
            ? constantOperand(frame.link, source.program, value)
            : constantLoan(frame, source.program, value, type, confined);
    }
    const given = content.owned() ? whole(frame, source, value) : slotValue(frame, source, value);
    if (heldAs(frame.link, type, content).same(heldValue)) {
        return given;
    }
    requireLoanType(frame.link, source.slot(value).type, type);
    requirePlace(frame.link, given);
    if (content.read() && frame.link.layout.loans.cell(type)) {
        return holding(frame.link, given, heldRead);
    }
    if (!content.read() || !frame.link.layout.loans.keeps(type) || is<Load>(frame.link.tree.expressions.at(given))) {
        return given;
    }
    // A type whose address the input keeps.
    const pointer = runtimeCall(frame.link, runtimeLend, given);
    return load(frame.link.tree, pointer, false);
}

// The variable that a place is a part of, or null.
export function variableOf(frame: Frame, value: ExpressionId): Id<Binding> | null {
    let row: Expression = frame.link.tree.expressions.at(value);
    while (true) {
        if (is<Reference>(row)) {
            const base = frame.original(row.binding);
            if (base === null) {
                return row.binding;
            }
            row = frame.link.tree.expressions.at(base);
        } else if (is<Member>(row)) {
            row = frame.link.tree.expressions.at(row.value);
        } else if (is<Subscript>(row)) {
            row = frame.link.tree.expressions.at(row.value);
        } else if (is<Load>(row)) {
            row = frame.link.tree.expressions.at(row.pointer);
        } else if (is<Invoke>(row) && is<Member>(frame.link.tree.expressions.at(row.callee))) {
            row = frame.link.tree.expressions.at(row.callee);
        } else {
            return null;
        }
    }
}

// Whether a call gets a part of the variable, including through a subscript or saved reference.
function reads(frame: Frame, value: ExpressionId, variable: Id<Binding>): boolean {
    const row = frame.link.tree.expressions.at(value);
    if (is<Choice>(row)) {
        return reads(frame, row.test, variable) || reads(frame, row.yes, variable) || reads(frame, row.no, variable);
    }
    if (is<Member>(row)) {
        return reads(frame, row.value, variable);
    }
    if (is<Load>(row)) {
        return reads(frame, row.pointer, variable);
    }
    if (is<Subscript>(row)) {
        return reads(frame, row.value, variable) || reads(frame, row.index, variable);
    }
    if (is<Reference>(row)) {
        const base = variableOf(frame, value);
        return base !== null && base.same(variable);
    }
    if (!is<Invoke>(row)) {
        return false;
    }
    for (let position: uint32 = 0; position < row.inputs.count; position += 1) {
        const input = frame.link.tree.expressions.item(row.inputs, position);
        const part = variableOf(frame, input);
        if (part !== null && part.same(variable)) {
            return true;
        }
        if (reads(frame, input, variable)) {
            return true;
        }
    }
    return false;
}

// Mojo makes the result of a call in its place, and refuses that if the call reads something there. The parts of a text are loans
// in objects of their own, which it does not follow. `moves` says whether the value is moved out of the variable.
function apart(
    frame: mut<Frame>,
    target: ExpressionId,
    value: ExpressionId,
    type: Id<Type>,
    moves: boolean,
): ExpressionId {
    const name = frame.link.tree.types.at(type).name;
    if (
        is<Intrinsic>(name) &&
        frame.link.tree.types.at(type).inputs.count === 0 &&
        name.name !== intrinsicString.name
    ) {
        return value;
    }
    // A pointer has its own origin. A subscript retains the original collection as its base.
    const destination = frame.link.tree.expressions.at(target);
    const variable = is<Load>(destination) ? null : variableOf(frame, target);
    const inside =
        variable !== null && is<Invoke>(frame.link.tree.expressions.at(value)) && reads(frame, value, variable);
    // A list that is written out gets its type only from a variable.
    const list = !is<Reference>(destination) && is<ListLiteral>(frame.link.tree.expressions.at(value));
    if (!inside && !list) {
        return value;
    }
    const kept = frame.keep(value, type);
    return moves ? frame.link.tree.expressions.add(new Take(kept)) : kept;
}

// Stores a value in a place that has one.
export function assign(
    frame: mut<Frame>,
    target: ExpressionId,
    value: ExpressionId,
    type: Id<Type>,
    moves: boolean,
): void {
    const given = apart(frame, target, value, type, moves);
    frame.statement(new Assign(target, given));
}

// Declares the variable of a slot with its first value, or without one.
export function declare(frame: mut<Frame>, source: Source, slot: SlotId, value: ExpressionId | null): void {
    const row = source.slot(slot);
    const type = fixedSlot(frame.link, slot) ?? contentType(frame.link, row.type, row.content);
    const held = heldAs(frame.link, row.type, row.content);
    // Traversal has a single read loan that no other operation can replace.
    if (value !== null && isLoop(row) && held.same(heldRead)) {
        if (is<Reference>(frame.link.tree.expressions.at(value))) {
            return frame.settle(slot, value);
        }
        return bindReference(frame, source, slot, value);
    }
    const role = row.role;
    if (
        value !== null &&
        is<SlotUse>(role) &&
        role.same(constantSlot) &&
        scalar(source.program.types.kind(row.type)) &&
        frame.isItem(value)
    ) {
        return frame.settle(slot, value);
    }
    const binding = frame.link.tree.bindings.add(new Binding(source.wanted(slot)));
    const first = value === null ? null : holding(frame.link, value, held);
    frame.statement(new Variable(binding, type, first));
    frame.bind(slot, binding, held);
}

// A local reference names the same place, with the origin inferred by Mojo.
function aliasOf(frame: mut<Frame>, source: Source, slot: SlotId, value: ExpressionId): Id<Binding> {
    const binding = frame.link.tree.bindings.add(new Binding(source.wanted(slot)));
    frame.statement(new Inferred(binding, value, true));
    frame.alias(binding, value);
    return binding;
}

function bindReference(frame: mut<Frame>, source: Source, slot: SlotId, value: ExpressionId): void {
    if (isTemporary(source.slot(slot)) && is<Reference>(frame.link.tree.expressions.at(value))) {
        return frame.settle(slot, value);
    }
    const alias = aliasOf(frame, source, slot, value);
    frame.bind(slot, alias, heldValue);
}

// Bind a computed address once, before other operands can change its index.
export function lendInput(frame: mut<Frame>, source: Source, slot: SlotId, value: ExpressionId): ExpressionId | null {
    const binding = aliasOf(frame, source, slot, value);
    if (source.nested(slot)) {
        return reference(frame.link.tree, binding);
    }
    frame.bind(slot, binding, heldValue);
    return null;
}

// Puts the result of the current operation where its slot is.
export function give(frame: mut<Frame>, source: Source, variables: Variables, slot: SlotId, result: Result): void {
    const value = result.value;
    if (source.empty(slot)) {
        if (!result.late) {
            frame.statement(new Evaluate(value, true));
        }
        return;
    }
    const row = source.slot(slot);
    const type = fixedSlot(frame.link, slot) ?? contentType(frame.link, row.type, row.content);
    const held = heldAs(frame.link, row.type, row.content);
    if (source.nested(slot) || variables.returned(slot)) {
        const moves = held.same(heldValue) && !still(frame.link.program, row.type);
        return frame.push(new Open(value, type, held, result.late, moves));
    }
    if (!variables.read(slot)) {
        // Nothing has to be released, for example `null` in a union with an owner.
        const ended = row.content.owned() && source.manual(row.type);
        if (!ended && is<ListLiteral>(frame.link.tree.expressions.at(value))) {
            frame.keep(value, type);
            return;
        }
        const unused = ended ? runtimeCall(frame.link, runtimeForget, value) : value;
        if (!result.late || ended) {
            frame.statement(new Evaluate(unused, ended));
        }
        return;
    }
    const space = frame.space(slot);
    if (space !== null) {
        const given = holding(frame.link, value, held);
        const filled = method1(frame.link.tree, space, "fill", given);
        return frame.statement(new Evaluate(filled, true));
    }
    if (variables.beginsAt(slot, frame.current)) {
        if (!held.same(heldValue) && variables.reference(source, slot)) {
            return bindReference(frame, source, slot, value);
        }
        return declare(frame, source, slot, value);
    }
    const place = frame.variable(slot);
    const target = holding(frame.link, place, held);
    const given = holding(frame.link, value, held);
    const moves = !still(frame.link.program, row.type);
    assign(frame, target, given, type, moves);
}

// Puts the result of a call where it belongs. Nothing goes on after a function that never returns.
export function finish(
    frame: mut<Frame>,
    source: Source,
    variables: Variables,
    id: OperationId,
    value: ExpressionId,
): void {
    const operation = source.code.body.row(id).operation;
    if (!is<Call>(operation)) {
        throw new Error("Expected a call");
    }
    const result = operation.result;
    if (result === null || !source.completes(id)) {
        return frame.statement(new Evaluate(value, true));
    }
    // A function gives the pointer of a loan, and everything else uses the place behind it.
    const row = source.slot(result);
    const held = heldAs(frame.link, row.type, row.content);
    const answer = retained(frame, source, id, row.type, value);
    const place = behind(frame.link.tree, answer, held);
    give(frame, source, variables, result, new Result(place, false));
}

// The input of a call at this position.
export function input(frame: mut<Frame>, source: Source, operation: Call, position: uint32): ExpressionId {
    const value = source.code.body.taken(source.code.body.at(operation.inputs, position));
    return taken(frame, source, value);
}

// A call of a function of the runtime that takes the inputs in their order, and the place in the source if it can fail.
export function plainCall(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    operation: Call,
    name: RuntimeName,
): ExpressionId {
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        inputs.append(input(frame, source, operation, position));
    }
    if (name.placed) {
        inputs.append(frame.link.place(source.code.body.row(id).origin));
    }
    const binding = frame.link.runtime(name);
    const callee = reference(frame.link.tree, binding);
    return invoke(frame.link.tree, callee, inputs);
}

// The type of the program of an input.
export function inputType(source: Source, operation: Call, position: uint32): TypeId {
    const value = source.code.body.taken(source.code.body.at(operation.inputs, position));
    if (!is<Id<Constant>>(value)) {
        return source.slot(value).type;
    }
    const constant = source.program.value(value);
    if (!is<CallableConstant>(constant)) {
        throw new Error("Expected a value with a slot or a function");
    }
    return constant.type;
}

// Take the ordered suffix of expressions left open for this operation.
export function takeInputs(frame: mut<Frame>, source: Source, native: boolean): void {
    const inputs = source.code.uses(frame.current);
    let count: uint32 = 0;
    let takes = false;
    let compute = native;
    for (let position: uint32 = 0; position < inputs.count; position += 1) {
        const input = source.code.use(source.code.at(inputs, position));
        const slot = readSlot(source.code, input);
        if (slot === null) {
            continue;
        }
        if (source.nested(slot)) {
            if (takes) {
                compute = true;
            }
            count += 1;
        } else if (input.action.same(useTake) && source.slot(slot).content.owned()) {
            if (source.layout.releasing.has(source.slot(slot).type) || frame.space(slot) !== null) {
                takes = true;
            }
        }
    }
    // An error in a later input must still find the earlier owner in its place.
    if (compute) {
        frame.flush();
    }
    frame.take(count);
}

export function resultValue(frame: mut<Frame>, source: Source, variables: Variables, result: SlotId): ExpressionId {
    const row = source.slot(result);
    const output = source.code.body.result;
    if (output === null || !output.type.same(row.type)) {
        throw new Error("Expected a result of the type that the body gives");
    }
    const held = heldAs(frame.link, row.type, row.content);
    if (variables.returned(result)) {
        const last = frame.pop();
        const whole = row.content.owned() ? onward(frame.link, row.type, last.value) : last.value;
        return holding(frame.link, whole, held);
    }
    const kept = whole(frame, source, result);
    return holding(frame.link, kept, held);
}
