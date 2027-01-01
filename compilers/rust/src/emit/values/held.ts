import { absence } from "../../layout/union.js";
import { rowAt, rowCount } from "@platform/list";
import { BindingRef } from "@core/bodies/structure";
import { type ExpressionKind, Literal, Read } from "@core/bodies/expressions";
import { type borrow, is, type mut } from "@platform/core";
import type { Invocation, Storage } from "@program/targets/control/bodies";
import {
    Lend,
    Immediate,
    type Location,
    MoveValue,
    SelectOnly,
    type Suspension,
    type Use,
    CopyValue,
} from "@program/targets/control/events";
import { SliceAction } from "@core/operations/machine";
import { Address, Grown, Instruction, Optional, Variable } from "../../tree/expression.js";
import { projectionPlace } from "../expressions/places.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

// Nothing is read by a selection alone, unless a store follows it.
export function reachPlace(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): void {
    if (is<SelectOnly>(use.access) && use.mode.read()) {
        return;
    }
    const place: borrow<Location | null> = projectionPlace(page, use);
    if (place !== null) {
        if (is<BindingRef>(place.root)) {
            frame.reachArms(place, is<MoveValue>(use.access) ? null : value, is<Lend>(use.access) ? use.mode : null);
        }
        return;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    if (is<Read>(kind) && is<BindingRef>(kind.root)) {
        frame.reachWhole(kind.root);
    }
}

// A future cannot take a value and a loan of it together. Before the cut of an async body the loan of a complete list
// in a local is therefore written where it is read, inside the future.
function carried(frame: Frame, value: ExpressionId): boolean {
    const row = frame.tree.expressionAt(value);
    if (frame.boundary === null || !is<Instruction>(row) || !is<SliceAction>(row.operation) || row.inputs.count !== 1) {
        return false;
    }
    const list = frame.tree.expressionAt(frame.tree.expressions.item(row.inputs, 0));
    const owner = is<Address>(list) ? frame.tree.expressionAt(list.place) : list;
    return is<Variable>(owner) && frame.tree.bindings.at(owner.name).capture === null;
}

// Reading an existing shared reference does not observe the referent a second time.
export function sharedInput(frame: Frame, page: Source, use: Use, value: ExpressionId): boolean {
    if (
        !is<Lend>(use.access) ||
        !use.mode.read() ||
        use.convert !== null ||
        use.separated !== null ||
        !is<Immediate>(use.activation)
    ) {
        return false;
    }
    const read = frame.tree.expressionAt(value);
    const direct = is<Address>(read) && !read.mutable;
    const variable = is<Address>(read) ? frame.tree.expressionAt(read.place) : read;
    if (!is<Variable>(variable) || variable.write || variable.take || !frame.tree.isReference(value)) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    if (!is<Read>(kind) || !is<BindingRef>(kind.root) || !frame.name(kind.root).same(variable.name)) {
        return false;
    }
    const source = page.body.binding(kind.root);
    const binding = frame.tree.bindings.at(variable.name);
    const local =
        direct &&
        source.mode.owned() &&
        !binding.manual &&
        binding.capture === null &&
        binding.parts === null &&
        !binding.redirected &&
        !frame.tree.mixed(variable.name);
    return (
        !source.mutable &&
        !source.storage.captured &&
        !source.storage.replacesInput &&
        !source.storage.sharedCell &&
        (local || (!is<Address>(read) && frame.lentRead(page, variable.name)))
    );
}

// Whether a saved value needs no name of its own, because every read of it can write the expression again.
export function inPlace(frame: Frame, page: Source, use: Use, temporary: BindingRef, value: ExpressionId): boolean {
    const literal = frame.tree.expressionAt(value);
    if (is<Optional>(literal) && literal.value === null && is<Literal>(page.body.expression(use.expression).kind)) {
        const saved = page.body.binding(temporary);
        const home = rowAt(frame.storage, temporary.position);
        return (
            !saved.mutable &&
            !saved.mode.mutable() &&
            !saved.storage.addressRequired &&
            !saved.storage.suspended &&
            !saved.storage.captured &&
            !saved.storage.escapes &&
            !saved.storage.requiresBacking &&
            !home.explicitEnd &&
            !home.guardedLoan &&
            use.separated === null
        );
    }
    if (sharedInput(frame, page, use, value)) {
        const saved = page.body.binding(temporary);
        const storage: borrow<Storage> = saved.storage;
        return (
            saved.mode.read() &&
            saved.type.same(page.body.expression(use.expression).type) &&
            !saved.mutable &&
            !storage.addressRequired &&
            !storage.captured &&
            !storage.suspended &&
            !storage.conditional &&
            !storage.requiresBacking &&
            !storage.escapes
        );
    }
    return (
        stableScalar(frame, page, use, temporary, value) ||
        is<Grown>(frame.tree.expressionAt(value)) ||
        carried(frame, value)
    );
}

// A literal absence or a bitwise value with no changing address can stand for the save itself.
function stableScalar(frame: Frame, page: Source, use: Use, temporary: BindingRef, value: ExpressionId): boolean {
    const saved = page.body.binding(temporary);
    const row = page.body.expression(use.expression);
    const storage: borrow<Storage> = saved.storage;
    if (
        use.convert !== null ||
        !is<CopyValue>(use.access) ||
        !saved.type.same(row.type) ||
        saved.mutable ||
        saved.mode.mutable() ||
        storage.addressRequired ||
        storage.captured ||
        storage.conditional ||
        storage.suspended ||
        storage.escapes ||
        storage.requiresBacking
    ) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (is<Literal>(kind)) {
        return page.program.types.kind(row.type).numeric() || absence(page.program, row.type);
    }
    if (!page.program.types.kind(row.type).numeric()) {
        const variable = frame.tree.expressionAt(value);
        if (
            !is<Variable>(variable) ||
            variable.write ||
            variable.take ||
            frame.tree.isReference(value) ||
            !page.layout.bitwise(row.type) ||
            !saved.mode.owned()
        ) {
            return false;
        }
    }
    if (!is<Read>(kind) || !is<BindingRef>(kind.root)) {
        return false;
    }
    const source = page.body.binding(kind.root);
    return (
        !source.mutable &&
        !source.mode.mutable() &&
        !source.storage.addressRequired &&
        !source.storage.captured &&
        !source.storage.replacesInput &&
        source.type.same(saved.type)
    );
}

export function stableUpdate(page: Source, use: Use): boolean {
    const place: borrow<Location | null> = page.body.place(use);
    if (place === null || rowCount(place.path) !== 0 || !is<BindingRef>(place.root)) {
        return false;
    }
    const row = page.body.binding(place.root);
    const storage: borrow<Storage> = row.storage;
    return (
        page.program.types.kind(row.type).numeric() &&
        !row.mode.mutable() &&
        !storage.addressRequired &&
        !storage.captured &&
        !storage.sharedCell &&
        !page.layout.families.groups.storedLoan(storage) &&
        !storage.escapes &&
        !storage.requiresBacking
    );
}
