import { Store } from "@core/bodies/statements";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Invocation } from "@program/targets/control/bodies";
import { eventAt } from "../frame/events.js";
import { complete, quiet } from "../cleanup/entries.js";
import { IdList } from "@base/identity/list";
import {
    AppendRange,
    type Construct,
    type ExpressionKind,
    FieldGroup,
    Initializer,
    Interpolate,
    Literal,
    Read,
} from "@core/bodies/expressions";
import { ExpressionRef, type Point, sameNode, type StatementRef } from "@core/bodies/structure";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import { Lend, SelectOnly, MoveValue, type Suspension, type Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import { ArrayShape, ListShape, ObjectShape } from "../../layout/model/shape.js";
import { runtimeAddByte, runtimeAppendAll, runtimeAppendBytes } from "../../runtime/catalog.js";
import { Assign, Element, type Expression } from "../../tree/expression.js";
import { Binding } from "../../tree/binding.js";
import { copierOf, same } from "../values/copy.js";
import { type ExpressionId, integer, invokeMember, member, nothing, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { fieldRow, keyField } from "../values/place.js";
import type { Stored } from "../frame/address.js";
import { Whole } from "../values/slice.js";

function owner(source: Source, point: Point): TypeId {
    const node = point.node;
    if (!is<ExpressionRef>(node)) {
        throw new Error("Missing construction owner");
    }
    return source.body.expression(node).type;
}

function set(frame: mut<Frame>, destination: ExpressionId, value: ExpressionId): void {
    const assignment = frame.link.tree.addExpression(new Assign(destination, value));
    frame.effect(assignment);
}

export function installField(
    frame: mut<Frame>,
    source: Source,
    receiver: ExpressionId,
    part: Initializer<Use>,
    value: Stored,
): void {
    const type = owner(source, part.install);
    const shape = source.layout.shapes.at(type);
    if (is<ListShape>(shape)) {
        let items = new IdList<Expression>();
        if (shape.packed) {
            items.append(receiver);
            items.append(value.value);
            const push = frame.link.invoke(runtimeAddByte, items);
            frame.effect(push);
        } else {
            items.append(value.value);
            const push = invokeMember(frame.link.tree, receiver, "push", items);
            frame.effect(push);
        }
    } else if (is<ArrayShape>(shape)) {
        const index = integer(frame.link.tree, part.position);
        const destination = frame.link.tree.addExpression(new Element(receiver, index));
        set(frame, destination, value.value);
    } else {
        const field = fieldRow(source, type, part.position);
        const destination = member(frame.link.tree, receiver, field.name);
        set(frame, destination, value.value);
        const key = value.key;
        if (key !== null) {
            const second = member(frame.link.tree, receiver, keyField(source, type, part.position));
            set(frame, second, key);
        }
    }
    complete(frame, source, part.install);
}

// A tagged union holds the list below its tag. The store then makes a new pair, and the list is copied for it.
function storesTagged(source: Source, id: StatementRef): boolean {
    const row = source.body.statement(id);
    if (!is<Store<Use>>(row.kind)) {
        throw new Error("A list prefix needs its selected store");
    }
    return source.layout.shapes.tagged(source.body.expression(row.kind.place.expression).type);
}

export function appendRange(
    frame: mut<Frame>,
    source: Source,
    receiver: ExpressionId,
    part: AppendRange<Use>,
    value: Stored,
): void {
    const shape = source.layout.shapes.at(owner(source, part.install));
    if (!is<ListShape>(shape) && !is<ArrayShape>(shape)) {
        throw new Error("Spread requires a selected collection");
    }
    const packed = is<ListShape>(shape) ? shape.packed : shape.packed;
    const element = is<ListShape>(shape) ? shape.element : shape.element;
    const from = source.body.expression(part.source.expression).type;
    const grant = eventAt(source.body, part.install).giveTo;
    const store = frame.storing;
    if (
        grant !== null &&
        store !== null &&
        sameNode(grant, store) &&
        part.whole &&
        is<ListShape>(shape) &&
        from.same(owner(source, part.install)) &&
        same(source.layout, element) &&
        !source.layout.releasing.has(from) &&
        !storesTagged(source, store)
    ) {
        // The old list remains unchanged while the suffix is constructed.
        let prefix = frame.prefix;
        if (prefix === null) {
            prefix = frame.link.tree.bindings.add(new Binding("prefix", 1));
            frame.prefix = prefix;
            frame.prefixType = from;
        }
        const target = reference(frame.link.tree, prefix);
        set(frame, target, value.value);
        complete(frame, source, part.install);
        return;
    }
    const items = frame.keep(value.value, "items");
    const whole = new Whole(frame, source, from, items);
    let inputs = whole.behind(frame, receiver);
    if (packed) {
        inputs.append(integer(frame.link.tree, part.remaining));
    } else {
        inputs.append(
            is<MoveValue>(part.source.access) ? nothing(frame.link.tree) : copierOf(frame.link, source.layout, element),
        );
    }
    const append = frame.link.invoke(packed ? runtimeAppendBytes : runtimeAppendAll, inputs);
    frame.effect(append);
    complete(frame, source, part.install);
}

function simpleInstall(frame: Frame, source: Source, point: Point): boolean {
    return quiet(frame, source, point) && eventAt(source.body, point).giveTo === null;
}

export function independent(frame: Frame, values: List<Stored>): boolean {
    for (let i: uint32 = 0; i < rowCount(values); i += 1) {
        const value = rowAt(values, i);
        if (value.key !== null || !frame.link.tree.scalar(value.value)) {
            return false;
        }
    }
    return true;
}

// A JS literal evaluates these operands in order without any prefix statements.
export function directList(frame: Frame, source: Source, node: Construct<Use>, element: TypeId): boolean {
    if (!quiet(frame, source, node.complete)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<AppendRange<Use>>(part)) {
            const type = source.body.expression(part.source.expression).type;
            const shape = source.layout.shapes.at(type);
            if (
                !simpleInstall(frame, source, part.install) ||
                !part.whole ||
                !is<ListShape>(shape) ||
                shape.packed ||
                source.layout.outside.gives(type) ||
                !simpleItem(frame, source, part.source)
            ) {
                return false;
            }
        } else if (is<Initializer<Use>>(part)) {
            if (
                part.position !== i ||
                !simpleInstall(frame, source, part.install) ||
                !source.body.expression(part.value.expression).type.same(element) ||
                !simpleItem(frame, source, part.value)
            ) {
                return false;
            }
        } else {
            return false;
        }
    }
    return true;
}

// One literal stores all fields at once in the order of the layout, after the
// inputs ran in the order of the source. A field that owes an end may only come
// last. An earlier one must be in the receiver when a later input fails.
export function directObject(frame: Frame, source: Source, node: Construct<Use>, type: TypeId): boolean {
    const shape = source.layout.shapes.at(type);
    const count = rowCount(node.parts);
    if (!is<ObjectShape>(shape) || count !== shape.fields.count || !quiet(frame, source, node.complete)) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const part = rowAt(node.parts, i);
        if (is<AppendRange<Use>>(part) || is<FieldGroup<Use>>(part)) {
            return false;
        }
        if (!quiet(frame, source, part.install)) {
            return false;
        }
        if (i + 1 < count && source.layout.releasing.has(fieldRow(source, type, part.position).type)) {
            return false;
        }
    }
    return true;
}

function simpleItem(frame: Frame, source: Source, use: Use): boolean {
    const row = source.body.expression(use.expression);
    const saved = use.save;
    if (
        saved !== null &&
        (!frame.homes.unnamed(saved) ||
            !source.body.binding(saved).mode.owned() ||
            source.ends(saved) ||
            is<Lend | SelectOnly>(use.access) ||
            frame.homes.key(saved) !== null)
    ) {
        return false;
    }
    if (!quiet(frame, source, use.observe) || (use.convert !== null && !quiet(frame, source, use.convert))) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (is<Literal>(kind)) {
        return kind.install === null || quiet(frame, source, kind.install);
    }
    if (is<Interpolate<Use>>(kind)) {
        for (let i: uint32 = 0; i < rowCount(kind.parts); i += 1) {
            if (!simpleItem(frame, source, rowAt(kind.parts, i))) {
                return false;
            }
        }
        return true;
    }
    return is<Read>(kind) && (kind.acquire === null || quiet(frame, source, kind.acquire));
}
