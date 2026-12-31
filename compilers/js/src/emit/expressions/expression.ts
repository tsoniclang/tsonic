import type { Fault } from "@types/domains/operators";
import { fromOrigin } from "../frame/bindings.js";
import type { Selection } from "@program/targets/control/select";
import { explicitWork, nativeStep } from "../cleanup/groups.js";
import {
    assign,
    bounds,
    completedValue,
    decision,
    delivery,
    knownDecision,
    enclosed,
    load,
    consumed,
    protectedOperation,
    temporary,
    testInput,
} from "./result.js";
import {
    DispatchSlot,
    Forward,
    Host,
    type Invocation,
    type Target,
    Task,
    signalClosed as closed,
    signalCompleted as completed,
    signalFailed as failed,
} from "@program/targets/control/bodies";
import { complete, quiet } from "../cleanup/entries.js";
import type { Types } from "@types/formation/formation";
import type { TypeId } from "@types/rows/type-rows";
import { CallSignature } from "@core/storage/signature";
import { directArgument } from "../../layout/loans/forms.js";
import {
    BoundCheck,
    MeasuredLength,
    CopyValue,
    Deref,
    Lend,
    type Location,
    SelectOnly,
    type Suspension,
    Use,
} from "@program/targets/control/events";
import { declare } from "../frame/declarations.js";
import { ListAction, MachineTarget, ReplaceValue, SliceAction, Storage } from "@core/operations/machine";
import { Id } from "@base/identity/id";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { kindNever, kindString, kindTask, kindVoid } from "@types/domains/domains";
import { TruthLiteral, keywordEmpty } from "../../tree/literal.js";
import {
    AppendRange,
    ArmValue,
    Call,
    Cast,
    Coalesce,
    Compare,
    Conditional,
    Construct,
    Element,
    type ExpressionKind,
    Field,
    FieldGroup,
    Fill,
    FunctionValue,
    type Initializer,
    Interpolate,
    Literal,
    Negate,
    Prefix,
    Projection,
    Read,
    Scalar,
    SharedField,
    ShortCircuit,
    Start,
    type ThroughLoan,
    TypeTest,
    Wait,
} from "@core/bodies/expressions";
import { BindingRef, type ExpressionRef, type Point, samePoint } from "@core/bodies/structure";
import { Error, type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { Address, Stored } from "../frame/address.js";
import { ObjectFields, content, emptyObject, fieldAddress, fieldRow, held } from "../values/place.js";
import { type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { appendRow, createList, popRow, rowAt, rowCount } from "@platform/list";
import { ArrayShape, ListShape, SliceShape, UnionShape } from "../../layout/model/shape.js";
import { runtimeAt, runtimeBackground, runtimeObserved, runtimeTakeTask } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { same } from "../values/copy.js";
import { Choice, type Expression, Spread } from "../../tree/expression.js";
import {
    operatorAdd,
    operatorAnd,
    operatorAwait,
    operatorCoalesce,
    operatorNot,
    operatorOr,
} from "../../tree/operator.js";
import { Caught, If, Protect, type Statement } from "../../tree/statement.js";
import { releaser } from "../cleanup/release.js";
import { eventAt } from "../frame/events.js";
import { type ExpressionId, binary, integer, invoke2, list, member, reference, unary } from "../frame/expression.js";
import { emptyArray, emptyList, zeroArray } from "../values/array.js";
import { constantValue, readConstant } from "../values/constant.js";
import { arithmetic, convert, relation, single } from "../values/number.js";
import { formatted, joined } from "../values/text.js";
import { active, present, untagged } from "../values/union.js";
import { buildView } from "../values/view.js";
import { handoff, holdInputs, invoke, passInputs } from "./calls.js";
import { closure } from "./closures.js";
import { appendRange, directList, directObject, independent, installField } from "./construction.js";
import { replaceable } from "../../layout/model/shape.js";
import { checkReads, localIndex, omitted } from "./bounds.js";
import { inputAt, original, passing } from "./inputs.js";
import {
    establish,
    observe,
    represented,
    save,
    takes,
    takesOriginal,
    takesPlace,
    takesValue,
    wholeBinding,
} from "./places.js";
import { zeros } from "@base/identity/uint32-vector";

export function writeExpression(frame: mut<Frame>, source: Source, use: Use, passLocation: boolean): Stored {
    const id = use.expression;
    const site = source.body.expression(id).site;
    const mark = frame.link.tree.current;
    frame.link.from(source.program, site);
    const raw = selected(frame, source, use, passLocation);
    const row = source.body.expression(id);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    let finish: Point | null = null;
    if (is<Literal>(kind)) {
        finish = kind.install;
    } else if (is<FunctionValue<Use>>(kind)) {
        finish = kind.complete;
    } else if (is<Read>(kind)) {
        finish = kind.acquire;
    } else if (is<Projection<Use>>(kind)) {
        finish = kind.acquire;
    } else if (is<Conditional<Use>>(kind)) {
        finish = kind.test.decision;
    } else if (is<ShortCircuit<Use>>(kind)) {
        finish = kind.left.decision;
    } else if (is<Coalesce<Use>>(kind)) {
        finish = kind.left.decision;
    }
    const result = completedValue(frame, source, finish, raw);
    frame.link.tree.from(mark);
    return result;
}

export function writeUse(frame: mut<Frame>, source: Source, use: Use): Stored {
    return operand(frame, source, use, true);
}

// The consumer uses the operand at once, so a value without an end needs no name.
export function writeWhole(frame: mut<Frame>, source: Source, use: Use): Stored {
    frame.direct.insert(use.expression.position, 0, takesValue);
    return operand(frame, source, use, true);
}

export function writeValue(frame: mut<Frame>, source: Source, use: Use): ExpressionId {
    const input = operand(frame, source, use, false);
    return load(frame, input);
}

function operand(frame: mut<Frame>, source: Source, use: Use, passLocation: boolean): Stored {
    const value = writeExpression(frame, source, use, passLocation);
    const child = source.body.expression(use.expression);
    if (source.program.types.kind(child.type).same(kindTask)) {
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = child.kind;
        if (is<Call<Use, Invocation>>(kind) && !kind.target.retainsTask) {
            const signature = kind.target.signature;
            const mode = is<CallSignature>(signature)
                ? signature.content.local()
                : source.program.types.resultBinding(signature).access;
            if (mode.value()) {
                const watched = frame.link.invoke1(runtimeObserved, value.value);
                return observedUse(frame, source, use, new Stored(watched, null), passLocation);
            }
        }
    }
    return observedUse(frame, source, use, value, passLocation);
}

export function transferUse(frame: mut<Frame>, source: Source, use: Use): Stored {
    const value = writeExpression(frame, source, use, true);
    return observedUse(frame, source, use, value, true);
}

function observedUse(frame: mut<Frame>, source: Source, use: Use, value: Stored, passLocation: boolean): Stored {
    const row = source.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    const point = is<Call<Use, Invocation>>(kind)
        ? kind.invoke
        : is<Wait<Use, Suspension>>(kind)
          ? kind.waiting.point
          : null;
    if (source.program.types.kind(row.type).same(kindNever)) {
        return point === null ? value : delivery(frame, source, eventAt(source.body, point), value);
    }
    const home = use.save;
    const place: borrow<Location | null> = use.place;
    let saved: Stored;
    if (
        home !== null &&
        is<Lend>(use.access) &&
        place !== null &&
        is<BindingRef>(place.root) &&
        home.position === place.root.position &&
        rowCount(place.path) === 0 &&
        source.body.binding(home).mode.owned()
    ) {
        // The location is the new owner itself. Establish it before the loan.
        const stored = save(frame, source, use, value);
        saved = observe(frame, source, use, stored, passLocation);
    } else {
        const observed = observe(frame, source, use, value, passLocation);
        saved = save(frame, source, use, observed);
    }
    if (point !== null) {
        const at = eventAt(source.body, point);
        saved = delivery(frame, source, at, saved);
        if (is<Wait<Use, Suspension>>(kind)) {
            const next = at.reachable ? kind.waiting.resume : kind.waiting.ready;
            saved = completedValue(frame, source, next, saved);
        }
        if (samePoint(use.observe, point)) {
            return completedValue(frame, source, use.convert, saved);
        }
    }
    return finishObservation(frame, source, use, saved);
}

function finishObservation(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    let saved = value;
    if (quiet(frame, source, use.observe)) {
        nativeStep(frame, source, eventAt(source.body, use.observe), completed);
    } else {
        if (!is<SelectOnly>(use.access)) {
            saved = held(frame, saved);
        }
        complete(frame, source, use.observe);
    }
    return completedValue(frame, source, use.convert, saved);
}

export function writeLiteral(frame: mut<Frame>, source: Source, use: Use, node: Literal): Stored {
    const read = is<SelectOnly>(use.access) && takes(frame, use, takesOriginal);
    if (read || (is<Lend>(use.access) && use.mode.read())) {
        return new Stored(readConstant(frame.link, source.program, source.layout, node.constant), null);
    }
    return new Stored(constantValue(frame.link, source.program, source.layout, node.constant), null);
}

export function writeRead(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Read): Stored {
    const root = node.root;
    if (is<BindingRef>(root)) {
        return new Stored(frame.homes.value(root), null);
    }
    return new Stored(frame.link.constant(source.program, root), null);
}

export function writeProjection(
    frame: mut<Frame>,
    source: Source,
    use: Use,
    node: Projection<Use>,
    passLocation: boolean,
): Stored {
    const id = use.expression;
    let value = writeValue(frame, source, node.base);
    const type = source.body.expression(node.base.expression).type;
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = node.part;
    if (is<Field>(part)) {
        const address = fieldAddress(frame, source, type, part.position, value);
        value = content(frame.link.tree, address);
        const place: borrow<Location | null> = source.body.expression(id).place;
        if (
            address.companion !== null &&
            place !== null &&
            rowCount(place.path) !== 0 &&
            is<Deref>(rowAt(place.path, rowCount(place.path) - 1))
        ) {
            return new Stored(value, address.companion);
        }
        return new Stored(value, address);
    } else if (is<SharedField>(part)) {
        if (source.layout.shapes.tagged(type)) {
            value = member(frame.link.tree, value, "value");
        }
        const address = new Address(value, null, part.name, null);
        return new Stored(content(frame.link.tree, address), address);
    } else if (is<ArmValue>(part)) {
        if (source.layout.shapes.encloses(type, part.type)) {
            const nullable = source.layout.shapes.nullable(part.type);
            const input = nullable ? frame.saved(value, source.body.expression(node.base.expression)) : value;
            value = untagged(frame.link.tree, input, nullable);
        }
    } else if (is<Element<Use>>(part)) {
        const event = eventAt(source.body, part.bounds);
        const local =
            (is<CopyValue>(use.access) || takes(frame, use, takesOriginal)) &&
            quiet(frame, source, part.bounds) &&
            localIndex(frame, source, event, part.selector);
        if (!local || !frame.link.tree.isName(value)) {
            value = frame.saved(value, source.body.expression(node.base.expression));
        }
        const check: borrow<Fault | BoundCheck | null> = event.check;
        const reading =
            is<Lend>(use.access) &&
            use.mode.read() &&
            !replaceable(source.program.types, source.body.expression(id).type, use.mode.local());
        const shape = source.layout.shapes.at(type);
        const contents =
            (is<CopyValue>(use.access) || reading || takes(frame, use, takesOriginal)) &&
            quiet(frame, source, part.bounds);
        if (
            contents &&
            !(passLocation && is<SelectOnly>(use.access)) &&
            is<ListShape>(shape) &&
            !shape.packed &&
            event.reachable &&
            is<BoundCheck>(check) &&
            !check.inclusive &&
            !omitted(source, check) &&
            is<MeasuredLength>(check.length) &&
            quiet(frame, source, check.length.at) &&
            !explicitWork(frame, source, event, failed)
        ) {
            const selected = writeWhole(frame, source, part.selector);
            let inputs = new IdList<Expression>();
            inputs.append(value);
            inputs.append(load(frame, selected));
            complete(frame, source, check.length.at);
            nativeStep(frame, source, event, failed);
            return new Stored(frame.link.invoke(runtimeAt, inputs), null);
        }
        const direct = contents && (check === null || (is<BoundCheck>(check) && omitted(source, check)));
        const given =
            direct || local ? writeWhole(frame, source, part.selector) : writeUse(frame, source, part.selector);
        let index = load(frame, given);
        const saved = part.selector.save;
        if (local && saved !== null) {
            frame.homes.alias(saved, index, null, index);
        }
        bounds(frame, source, part.bounds, value);
        if (is<SliceShape>(shape)) {
            const start = member(frame.link.tree, value, "start");
            index = binary(frame.link.tree, operatorAdd, start, index);
        }
        if (is<SliceShape>(shape) || (is<ListShape>(shape) && shape.packed)) {
            value = member(frame.link.tree, value, "data");
        }
        return new Stored(value, index);
    }
    return new Stored(value, null);
}

export function writeTypeTest(frame: mut<Frame>, source: Source, id: ExpressionRef, node: TypeTest<Use>): Stored {
    const type = source.body.expression(node.value.expression).type;
    const raw = writeUse(frame, source, node.value);
    const input = testInput(frame, source, node.value, raw);
    const value = frame.saved(input.value, source.body.expression(node.value.expression));
    const union = is<UnionShape>(source.layout.shapes.at(type));
    let result: ExpressionId | null = null;
    // A generic test can name a type excluded from the closed view. Only
    // actual members can be distinguished by a tag, typeof or presence.
    const types: borrow<Types> = source.program.types;
    for (let i: uint32 = 0; i < types.memberCount(type); i += 1) {
        const arm = types.member(type, i);
        if (types.kind(arm).same(kindNever)) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(node.types); j += 1) {
            if (!arm.same(rowAt(node.types, j))) {
                continue;
            }
            if (!union) {
                return new Stored(frame.link.tree.addExpression(new TruthLiteral(true)), null);
            }
            const test = active(frame.link.tree, source.layout, type, value, arm);
            result = result === null ? test : binary(frame.link.tree, operatorOr, result, test);
            break;
        }
    }
    const matches = result === null ? frame.link.tree.addExpression(new TruthLiteral(false)) : result;
    return new Stored(matches, null);
}

export function writeCast(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Cast<Use>,
    passLocation: boolean,
): Stored {
    const input = operand(frame, source, node.value, passLocation || node.delivery !== null);
    const point = node.value.handoff;
    const numeric = node.numeric;
    const delivery = node.delivery;
    let result: Stored;
    if (numeric !== null) {
        const check = eventAt(source.body, point);
        if (!check.reachable || check.check === null) {
            result = new Stored(convert(frame, numeric, input.value, null), null);
        } else {
            const outside = explicitWork(frame, source, check, failed);
            const raw = outside ? frame.saved(input.value, source.body.expression(node.value.expression)) : input.value;
            frame.enter();
            const value = convert(frame, numeric, raw, "Convert");
            result = protectedOperation(frame, source, check, new Stored(value, null), false);
        }
    } else if (delivery !== null) {
        result = new Stored(buildView(frame, source, delivery, input), null);
    } else {
        result = writeAs(frame, source, node.value, source.body.expression(id).type, input);
    }
    return completedValue(frame, source, point, result);
}

export function writeScalar(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Scalar<Use>): Stored {
    // Left spines can be much deeper than native or compiler recursion permits.
    let parents = createList<ExpressionRef>();
    let current = id;
    let child = node.left.expression;
    while (true) {
        const nested: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(child).kind;
        if (!is<Scalar<Use>>(nested)) {
            break;
        }
        appendRow(parents, current);
        current = child;
        child = nested.left.expression;
    }
    const first: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(current).kind;
    if (!is<Scalar<Use>>(first)) {
        throw new Error("Expected a scalar at the base of the operand chain");
    }
    let left = writeWhole(frame, source, first.left);
    let height: uint32 = 0;
    while (true) {
        const row = source.body.expression(current);
        frame.link.from(source.program, row.site);
        const operation: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
        if (!is<Scalar<Use>>(operation)) {
            throw new Error("Invalid pending scalar");
        }
        const right: borrow<Use | null> = operation.right;
        let value: ExpressionId;
        if (right === null) {
            value = single(frame, operation.operation, left.value);
        } else {
            const args = pair(frame, source, left.value, operation.left, right);
            const check = eventAt(source.body, operation.compute);
            if (!check.reachable || check.check === null) {
                value = arithmetic(frame, operation.operation, args.at(0), args.at(1), null);
            } else {
                const outside = explicitWork(frame, source, check, failed);
                const a = outside
                    ? frame.saved(args.at(0), source.body.expression(operation.left.expression))
                    : args.at(0);
                const b = outside ? frame.saved(args.at(1), source.body.expression(right.expression)) : args.at(1);
                frame.enter();
                const site = operation.operation.operator.label;
                const raw = arithmetic(frame, operation.operation, a, b, site);
                value = protectedOperation(frame, source, check, new Stored(raw, null), false).value;
            }
        }
        height += 1;
        if (height === 100) {
            value = frame.saved(value, row);
            height = 0;
        }
        left = completedValue(frame, source, operation.compute, new Stored(value, null));
        if (rowCount(parents) === 0) {
            return left;
        }
        current = popRow(parents);
        const parent: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(current).kind;
        if (!is<Scalar<Use>>(parent)) {
            throw new Error("Invalid scalar parent");
        }
        frame.direct.insert(parent.left.expression.position, 0, takesValue);
        left = observedUse(frame, source, parent.left, left, true);
    }
}

export function writeNegate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Negate<Use>): Stored {
    const value = writeUse(frame, source, node.value);
    return new Stored(unary(frame.link.tree, operatorNot, value.value), null);
}

export function writeCompare(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Compare<Use>): Stored {
    const left = writeWhole(frame, source, node.left);
    const args = pair(frame, source, left.value, node.left, node.right);
    return new Stored(binary(frame.link.tree, relation(node.relation), args.at(0), args.at(1)), null);
}

export function writePrefix(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Prefix<Use>,
    passLocation: boolean,
): Stored {
    for (let i: uint32 = 0; i < rowCount(node.effects); i += 1) {
        const value = writeValue(frame, source, rowAt(node.effects, i));
        frame.effect(value);
    }
    return operand(frame, source, node.result, passLocation);
}

export function writeConditional(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
    passLocation: boolean,
): Stored {
    const given = writeUse(frame, source, node.test);
    const test = decision(frame, source, node.test, given, false);
    const known = knownDecision(frame, source, node.test.decision);
    if (known !== null) {
        frame.effect(test.value);
        const arm: borrow<Use> = known ? node.yes : node.no;
        const value = operand(frame, source, arm, passLocation);
        return completedValue(frame, source, known ? node.installs.yes : node.installs.no, value);
    }
    frame.enterArm();
    const aValue = operand(frame, source, node.yes, passLocation);
    const yes = completedValue(frame, source, node.installs.yes, aValue);
    let first = frame.leaveArm();
    frame.enterArm();
    const bValue = operand(frame, source, node.no, passLocation);
    const no = completedValue(frame, source, node.installs.no, bValue);
    let second = frame.leaveArm();
    if (first.count() === 0 && second.count() === 0 && yes.key === null && no.key === null) {
        return new Stored(frame.link.tree.addExpression(new Choice(test.value, yes.value, no.value)), null);
    }
    const origin = source.body.expression(id);
    const named = fromOrigin(frame.link, null, origin.names);
    const result = temporary(frame, yes.key !== null || no.key !== null, named);
    assign(frame, first, result, yes);
    assign(frame, second, result, no);
    const a = frame.link.tree.block(first);
    const b = frame.link.tree.block(second);
    frame.statement(new If(test.value, a, b));
    return result;
}

export function writeShortCircuit(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): Stored {
    return shortcut(frame, source, node, false);
}

export function writeCoalesce(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Coalesce<Use>,
    passLocation: boolean,
): Stored {
    return shortcut(frame, source, node, passLocation);
}

function initializer(frame: mut<Frame>, source: Source, type: TypeId, part: Initializer<Use>): Stored {
    const shape = source.layout.shapes.at(type);
    const target = is<ArrayShape>(shape)
        ? shape.element
        : is<ListShape>(shape)
          ? shape.element
          : fieldRow(source, type, part.position).type;
    const input = writeWhole(frame, source, part.value);
    return writeAs(frame, source, part.value, target, input);
}

export function installGroup(
    frame: mut<Frame>,
    source: Source,
    type: TypeId,
    receiver: ExpressionId,
    part: FieldGroup<Use>,
): void {
    const value = writeUse(frame, source, part.source);
    const saved = part.source.save;
    if (saved === null || saved.position !== part.binding.position) {
        declare(frame, source, part.binding, value);
    }
    for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
        const field = rowAt(part.fields, j);
        const input = initializer(frame, source, type, field);
        installField(frame, source, receiver, field, input);
    }
}

export function writeConstruct(frame: mut<Frame>, source: Source, use: Use, node: Construct<Use>): Stored {
    const type = source.body.expression(use.expression).type;
    const shape = source.layout.shapes.at(type);
    let element: TypeId | null = null;
    if (is<ListShape>(shape) && !shape.packed) {
        element = shape.element;
    } else if (is<ArrayShape>(shape) && !shape.packed && !shape.half && rowCount(node.parts) === shape.length) {
        element = shape.element;
    }
    if (
        element !== null &&
        (rowCount(node.parts) === 0 || same(source.layout, element)) &&
        directList(frame, source, node, element)
    ) {
        return literalList(frame, source, node);
    }
    if (directObject(frame, source, node, type)) {
        return literalObject(frame, source, node, type);
    }
    const receiver = frame.homes.value(node.receiver);
    let initial: ExpressionId;
    if (is<ArrayShape>(shape)) {
        initial = emptyArray(frame.link.tree, shape);
    } else if (is<ListShape>(shape)) {
        const zero = integer(frame.link.tree, 0);
        initial = emptyList(frame.link, shape, zero);
    } else {
        initial = emptyObject(frame, source, type);
    }
    establish(frame, source, use, node.receiver, new Stored(initial, null));
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<AppendRange<Use>>(part)) {
            const spread = writeUse(frame, source, part.source);
            appendRange(frame, source, receiver, part, spread);
        } else if (is<FieldGroup<Use>>(part)) {
            installGroup(frame, source, type, receiver, part);
        } else {
            const input = initializer(frame, source, type, part);
            installField(frame, source, receiver, part, input);
        }
    }
    complete(frame, source, node.complete);
    return new Stored(receiver, null);
}

export function writeFill(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Fill): Stored {
    const shape = source.layout.shapes.at(source.body.expression(id).type);
    if (!is<ArrayShape>(shape)) {
        throw new Error("Fill requires a closed array shape");
    }
    return new Stored(zeroArray(frame.link.tree, source.layout.shapes, shape), null);
}

export function writeInterpolate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Interpolate<Use>): Stored {
    let parts = createList<Stored>();
    let first: uint32 = 0;
    let startsAsText = false;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const type = source.body.expression(part.expression).type;
        frame.enter();
        const value = writeWhole(frame, source, part);
        const text = formatted(frame, source, type, value.value);
        // A formatter converts a character or float to text. Other operands pass through.
        if (i < 2 && (text.position !== value.value.position || source.program.types.kind(type).same(kindString))) {
            startsAsText = true;
        }
        const prefix = frame.leave();
        first = passInputs(frame, parts, first, prefix);
        appendRow(parts, new Stored(text, null));
    }
    return new Stored(joined(frame, parts, startsAsText), null);
}

export function writeFunctionValue(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: FunctionValue<Use>,
    forward: Forward | null,
): Stored {
    let captures = createList<Stored>();
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const use = rowAt(node.captures, i);
        const root = wholeBinding(use);
        if (is<Lend>(use.access) && use.save === null && root !== null && source.body.binding(root).storage.captured) {
            // A nested lexical loan keeps the same live binding across the whole dereference.
            operand(frame, source, use, false);
            appendRow(captures, new Stored(frame.homes.base(root), frame.homes.key(root)));
        } else {
            const item = writeUse(frame, source, use);
            appendRow(captures, held(frame, item));
        }
    }
    return new Stored(closure(frame, source, node, captures, forward), null);
}

export function writeCall(frame: mut<Frame>, source: Source, use: Use, node: Call<Use, Invocation>): Stored {
    let args = createList<Stored>();
    let first: uint32 = 0;
    const callee: borrow<Use | null> = node.callee;
    if (callee !== null) {
        const callable = writeExpression(frame, source, callee, false);
        const name = observedUse(frame, source, callee, callable, false);
        // Calling a member would bind its base as this. Read the function first.
        const direct = frame.link.tree.isName(name.value);
        appendRow(args, direct ? name : held(frame, name));
    }
    const target: borrow<Target> = node.target.target;
    const receiver: borrow<Use | null> = node.receiver;
    const skip: uint32 = receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < rowCount(node.inputs) + skip; i += 1) {
        frame.enter();
        const item = callInput(frame, source, node, i);
        const prefix = frame.leave();
        first = passInputs(frame, args, first, prefix);
        appendRow(args, item);
        if (i === 0 && item.key === null && is<MachineTarget>(target) && is<ReplaceValue>(target.operation)) {
            // The place is the local itself. A name for it would take the store in its stead.
            first = 1;
        }
    }
    handoff(frame, source, node, args, first);
    const event = eventAt(source.body, node.invoke);
    const effect = source.program.types.kind(source.body.expression(use.expression).type).same(kindVoid);
    frame.enter();
    let value = invoke(frame, source, node, args, use);
    if (callee !== null && callee.mode.owned() && !is<Id<ClosureKey>>(target)) {
        const type = source.body.expression(callee.expression).type;
        if (source.layout.suppliers.ends(type)) {
            value = consumed(frame, source, type, rowAt(args, 0).value, value);
        }
    }
    return protectedOperation(frame, source, event, value, effect);
}

export function writeStart(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Start<Use>): Stored {
    const task = transferUse(frame, source, node.task);
    if (!node.background) {
        return task;
    }
    const type = source.program.types.argument(source.body.expression(node.task.expression).type, 0);
    let inputs = new IdList<Expression>();
    inputs.append(frame.saved(task.value, source.body.expression(node.task.expression)));
    inputs.append(releaser(frame.link, source.program, source.layout, type));
    inputs.append(frame.link.driverFunction(source.program, source.layout.selection.facts.driver.frame));
    inputs.append(frame.executorValue());
    const report = source.layout.selection.facts.driver.report;
    if (report === null) {
        throw new Error("Missing selected background reporter");
    }
    const notify = frame.link.instance(source.program, report);
    frame.enter();
    const admit = frame.link.invoke(runtimeBackground, inputs);
    frame.effect(admit);
    const body = frame.leave();
    const attempt = frame.link.tree.block(body);
    const error = frame.link.tree.bindings.add(new Binding("error", 1));
    frame.enter();
    const reporter = reference(frame.link.tree, notify);
    const failure = reference(frame.link.tree, error);
    const background = frame.link.tree.addExpression(new TruthLiteral(true));
    const call = invoke2(frame.link.tree, reporter, failure, background);
    frame.effect(call);
    const items = frame.leave();
    const handler = frame.link.tree.block(items);
    frame.statement(new Protect(attempt, new Caught(error, handler, null)));
    return new Stored(frame.link.tree.addExpression(keywordEmpty), null);
}

export function writeWait(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Wait<Use, Suspension>): Stored {
    const waiting: borrow<Suspension> = node.waiting;
    const at = eventAt(source.body, waiting.point);
    const pending = at.reachable && !samePoint(waiting.pending, waiting.point);
    if (
        !enclosed(frame, source, at) &&
        quiet(frame, source, node.task.handoff) &&
        (!pending || quiet(frame, source, waiting.pending))
    ) {
        frame.direct.insert(node.task.expression.position, 0, takesValue);
    }
    const operand = transferUse(frame, source, node.task);
    const task = completedValue(frame, source, node.task.handoff, operand);
    const driver = source.layout.selection.facts.driver;
    const producer: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(
        node.task.expression,
    ).kind;
    let native = driver.frame === null;
    if (is<Call<Use, Invocation>>(producer) && !producer.target.retainsTask) {
        const target: borrow<Target> = producer.target.target;
        const selection: borrow<Selection> = source.layout.selection;
        if (is<Id<InstanceKey>>(target)) {
            native =
                native ||
                is<Task>(selection.body(selection.facts.bodies.instance(target), producer.target.domain).form);
        } else if (is<Id<ClosureKey>>(target)) {
            native =
                native || is<Task>(selection.body(selection.facts.bodies.closure(target), producer.target.domain).form);
        }
    }
    const promise = native ? task.value : frame.link.invoke1(runtimeTakeTask, task.value);
    if (pending) {
        complete(frame, source, waiting.pending);
    }
    const effect = source.program.types.kind(source.body.expression(id).type).same(kindVoid);
    frame.enter();
    const value = unary(frame.link.tree, operatorAwait, promise);
    nativeStep(frame, source, at, closed);
    return protectedOperation(frame, source, at, new Stored(value, null), effect);
}

function selected(frame: mut<Frame>, source: Source, use: Use, passLocation: boolean): Stored {
    const id = use.expression;
    const row = source.body.expression(id);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (is<Literal>(kind)) {
        return writeLiteral(frame, source, use, kind);
    }
    if (is<Read>(kind)) {
        return writeRead(frame, source, id, kind);
    }
    if (is<Projection<Use>>(kind)) {
        // Nothing can change the literal at the root of a part that is copied.
        if (is<SelectOnly>(kind.base.access) && (is<CopyValue>(use.access) || takes(frame, use, takesOriginal))) {
            frame.direct.insert(kind.base.expression.position, 0, takesOriginal);
        }
        return writeProjection(frame, source, use, kind, passLocation);
    }
    if (is<TypeTest<Use>>(kind)) {
        return writeTypeTest(frame, source, id, kind);
    }
    if (is<Cast<Use>>(kind)) {
        return writeCast(frame, source, id, kind, passLocation);
    }
    if (is<Scalar<Use>>(kind)) {
        return writeScalar(frame, source, id, kind);
    }
    if (is<Negate<Use>>(kind)) {
        return writeNegate(frame, source, id, kind);
    }
    if (is<Compare<Use>>(kind)) {
        return writeCompare(frame, source, id, kind);
    }
    if (is<Prefix<Use>>(kind)) {
        return writePrefix(frame, source, id, kind, passLocation);
    }
    if (is<Conditional<Use>>(kind)) {
        return writeConditional(frame, source, id, kind, passLocation);
    }
    if (is<ShortCircuit<Use>>(kind)) {
        return writeShortCircuit(frame, source, id, kind);
    }
    if (is<Coalesce<Use>>(kind)) {
        return writeCoalesce(frame, source, id, kind, passLocation);
    }
    if (is<Construct<Use>>(kind)) {
        return writeConstruct(frame, source, use, kind);
    }
    if (is<Fill>(kind)) {
        return writeFill(frame, source, id, kind);
    }
    if (is<Interpolate<Use>>(kind)) {
        return writeInterpolate(frame, source, id, kind);
    }
    if (is<FunctionValue<Use>>(kind)) {
        return writeFunctionValue(frame, source, id, kind, is<Forward>(row.kernel) ? row.kernel : null);
    }
    if (is<Call<Use, Invocation>>(kind)) {
        return writeCall(frame, source, use, kind);
    }
    if (is<Start<Use>>(kind)) {
        return writeStart(frame, source, id, kind);
    }
    if (is<Wait<Use, Suspension>>(kind)) {
        return writeWait(frame, source, id, kind);
    }
    throw new Error("Unknown selected expression");
}

function pair(frame: mut<Frame>, source: Source, left: ExpressionId, input: Use, right: Use): IdList<Expression> {
    frame.enter();
    const value = writeWhole(frame, source, right);
    const statements = frame.leave();
    let pair = new IdList<Expression>();
    const inline = statements.count() === 0 || (frame.link.tree.inert(left) && frame.link.tree.checksOnly(statements));
    pair.append(inline ? left : frame.saved(left, source.body.expression(input.expression)));
    for (let i: uint32 = 0; i < statements.count(); i += 1) {
        frame.include(statements.at(i));
    }
    pair.append(value.value);
    return move(pair);
}

function shortcut(
    frame: mut<Frame>,
    source: Source,
    node: ShortCircuit<Use> | Coalesce<Use>,
    passLocation: boolean,
): Stored {
    const left: borrow<Use> = is<ShortCircuit<Use>>(node) ? node.left : node.left;
    const right: borrow<Use> = is<ShortCircuit<Use>>(node) ? node.right : node.fallback;
    const decisive: boolean | null = is<ShortCircuit<Use>>(node) ? node.decisive : null;
    const given = operand(frame, source, left, passLocation);
    const initial = decision(frame, source, left, given, decisive === null);
    const acquire = is<Coalesce<Use>>(node) ? node.acquire : null;
    const installs = is<ShortCircuit<Use>>(node) ? node.installs : node.installs;
    const takeLeft = decisive === null ? true : decisive;
    const keep = takeLeft ? installs.yes : installs.no;
    const replace = takeLeft ? installs.no : installs.yes;
    const known = knownDecision(frame, source, left.decision);
    if (!source.body.expression(right.expression).reachable || (known !== null && known === takeLeft)) {
        const acquired = completedValue(frame, source, acquire, initial);
        return completedValue(frame, source, keep, acquired);
    }
    if (known !== null) {
        frame.effect(initial.value);
        const fallback = operand(frame, source, right, passLocation);
        return completedValue(frame, source, replace, fallback);
    }
    frame.enterArm();
    const value = operand(frame, source, right, passLocation);
    const alternative = completedValue(frame, source, replace, value);
    let items = frame.leaveArm();
    const acquireWork = acquire !== null && !quiet(frame, source, acquire);
    const installWork = keep !== null && !quiet(frame, source, keep);
    if (!acquireWork && !installWork && items.count() === 0 && initial.key === null && alternative.key === null) {
        const op = decisive === null ? operatorCoalesce : decisive ? operatorOr : operatorAnd;
        return new Stored(binary(frame.link.tree, op, initial.value, alternative.value), null);
    }
    const origin = source.body.expression(left.expression);
    const named = fromOrigin(frame.link, null, origin.names);
    const result = temporary(frame, initial.key !== null, named);
    let before = new IdList<Statement>();
    assign(frame, before, result, initial);
    for (let i: uint32 = 0; i < before.count(); i += 1) {
        frame.include(before.at(i));
    }
    assign(frame, items, result, alternative);
    const body = frame.link.tree.block(items);
    const current = load(frame, result);
    const test = decisive === null ? present(frame.link.tree, current) : current;
    const enter = takeLeft ? unary(frame.link.tree, operatorNot, test) : test;
    frame.enter();
    if (acquire !== null && acquireWork) {
        complete(frame, source, acquire);
    }
    if (keep !== null && installWork) {
        complete(frame, source, keep);
    }
    const presentWork = frame.leave();
    const other = presentWork.count() === 0 ? null : frame.link.tree.block(presentWork);
    frame.statement(new If(enter, body, other));
    return result;
}

function literalList(frame: mut<Frame>, source: Source, node: Construct<Use>): Stored {
    let items = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<AppendRange<Use>>(part)) {
            const value = writeUse(frame, source, part.source);
            items.append(frame.link.tree.addExpression(new Spread(value.value)));
        } else if (!is<FieldGroup<Use>>(part)) {
            items.append(writeWhole(frame, source, part.value).value);
        }
    }
    return new Stored(list(frame.link.tree, items), null);
}

function literalObject(frame: mut<Frame>, source: Source, node: Construct<Use>, type: TypeId): Stored {
    let values = createList<Stored>();
    let order = zeros(rowCount(node.parts));
    let first: uint32 = 0;
    let sorted = true;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<AppendRange<Use>>(part) || is<FieldGroup<Use>>(part)) {
            throw new Error("A literal takes single fields");
        }
        frame.enter();
        const value = initializer(frame, source, type, part);
        const prefix = frame.leave();
        first = passInputs(frame, values, first, prefix);
        appendRow(values, value);
        order.replace(part.position, i);
        sorted = sorted && part.position === i;
    }
    if (!sorted && !independent(frame, values)) {
        holdInputs(frame, values, first);
    }
    let fields = new ObjectFields(type);
    for (let i: uint32 = 0; i < rowCount(values); i += 1) {
        fields.append(frame, source, i, rowAt(values, order.at(i)));
    }
    return new Stored(fields.build(frame), null);
}

export function writeAs(frame: mut<Frame>, source: Source, use: Use, target: TypeId, value: Stored): Stored {
    const id = use.save;
    const from =
        id !== null && source.body.binding(id).mode.owned()
            ? source.body.binding(id).type
            : source.body.expression(use.expression).type;
    return represented(frame, source, from, target, value);
}

function callInput(frame: mut<Frame>, source: Source, node: Call<Use, Invocation>, index: uint32): Stored {
    const invocation: borrow<Invocation> = node.target;
    const use = inputAt(node, index);
    const check = node.bounds;
    const target: borrow<Target> = invocation.target;
    if (check === null || !checkReads(source, eventAt(source.body, check), use)) {
        const place = index === 0 && is<MachineTarget>(target) && is<ReplaceValue>(target.operation);
        const whole = original(source, node, index) || passing(source, node, index);
        frame.direct.insert(use.expression.position, 0, place ? takesPlace : whole ? takesOriginal : takesValue);
    }
    if (is<MachineTarget>(target)) {
        const direct = is<Storage>(target.operation) || (index === 0 && is<ListAction | SliceAction>(target.operation));
        const item = operand(frame, source, use, !direct);
        const stored = target.storedInput(source.program.types, index);
        return stored === null ? item : writeAs(frame, source, use, stored, item);
    }
    const signature: borrow<CallSignature | TypeId> = invocation.signature;
    const type = is<CallSignature>(signature)
        ? source.program.input(source.program.at(signature.inputs, index)).type
        : source.program.types.parameterType(signature, index);
    let pass = !(index === 0 && is<DispatchSlot>(target));
    if (use.mode.mutable() && is<Id<InstanceKey>>(target) && is<Host>(invocation.domain)) {
        pass = !directArgument(source.layout.shapes, source.layout.selection, target, index);
    }
    const input = operand(frame, source, use, pass);
    return writeAs(frame, source, use, type, input);
}
