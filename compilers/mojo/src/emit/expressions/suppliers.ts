import { objectOrigins, storageOrigins } from "../frame/origins.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import type { Call } from "@core/bodies/expressions";
import type { InstanceKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Invocation, Target } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { type PassingMode, readPassing, type TypeId } from "@types/rows/type-rows";
import { loanForm, loanMaybe } from "../../layout/loan.js";
import { absence } from "../../layout/union.js";
import { type Expression, Invoke, TypeValue } from "../../tree/expression.js";
import { intrinsicRebind, intrinsicRebindVar } from "../../tree/intrinsic.js";
import type { Type } from "../../tree/type.js";
import { type ExpressionId, load, placeType, typeValue } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { heldRead, heldSpan, holding, rebound } from "../frame/held.js";
import type { Reading } from "../frame/source.js";
import { infersOrigins } from "../types/carried.js";
import {
    contentType,
    declaredType,
    interfaceLoan,
    openInput,
    readFrom,
    readsLoans,
    spanArm,
    valueType,
    usesOrigin,
} from "../types/typing.js";
import { declaredOwner } from "./calls.js";
import { covers, grant, Owners } from "./origins.js";
import { deliveredType } from "./places.js";

// An input of a constructor call that gives the object a loan.
class Supplier implements ImplicitlyCopyable {
    readonly input: uint32;
    readonly type: TypeId;
    readonly mode: PassingMode;
    // The loans inside the value of the input go into the object, and not a loan of the value.
    readonly carried: boolean;

    constructor(input: uint32, type: TypeId, mode: PassingMode, carried: boolean) {
        this.input = input;
        this.type = type;
        this.mode = mode;
        this.carried = carried;
    }
}

// One row for each input, also if it gives several loans.
function suppliersOf(
    link: Link,
    reading: Reading,
    call: Call<Use, Invocation>,
    signature: CallSignature,
): List<Supplier> {
    const origins = reading.program.types.binding(signature.origins);
    const offset: uint32 = signature.receiver ? 1 : 0;
    let seen = zeros(rowCount(call.inputs));
    let result = createList<Supplier>();
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        const row = origins.at(i);
        const position = row.parameter;
        if (position === null || (!row.carried && row.fieldCount() === 0) || seen.at(position) !== 0) {
            continue;
        }
        seen.replace(position, 1);
        const input = reading.program.input(reading.program.at(signature.inputs, position + offset));
        const carried = row.carried || interfaceLoan(link, input.type, input.content);
        appendRow(result, new Supplier(position, input.type, input.content, carried));
    }
    return move(result);
}

function givesRead(frame: Frame, supplier: Supplier): boolean {
    return supplier.carried ? readsLoans(frame.link, supplier.type) : supplier.mode.read();
}

function optionalLoan(frame: Frame, supplier: Supplier): boolean {
    return !supplier.carried && loanForm(frame.link.program, supplier.type, supplier.mode.mutable()).same(loanMaybe);
}

// Mojo infers one origin from one input. It infers nothing from an arm or from `None`, and it joins no origins.
function inferred(reading: Reading, frame: Frame, call: Call<Use, Invocation>, rows: List<Supplier>): boolean {
    let reads: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const supplier = rowAt(rows, i);
        const given = deliveredType(reading, rowAt(call.inputs, supplier.input));
        if (optionalLoan(frame, supplier) && !given.same(supplier.type)) {
            return false;
        }
        if (givesRead(frame, supplier)) {
            reads += 1;
        }
    }
    return reads < 2;
}

function joinedReads(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    rows: List<Supplier>,
): Id<Type> | null {
    let owners = new Owners(readPassing);
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const supplier = rowAt(rows, i);
        const input = rowAt(call.inputs, supplier.input);
        if (!givesRead(frame, supplier) || absence(reading.program, deliveredType(reading, input))) {
            continue;
        }
        if (supplier.carried) {
            owners.carried(reading, frame, input);
        } else {
            owners.add(reading, frame, input);
        }
    }
    return owners.origin(frame.link);
}

// The argument with the origin of the object, where Mojo does not convert it by itself.
function supplied(frame: mut<Frame>, supplier: Supplier, origin: Id<Type> | null, value: ExpressionId): ExpressionId {
    if (!supplier.carried && supplier.mode.read() && spanArm(frame.link, supplier.type)) {
        return origin === null ? holding(frame.link, value, heldSpan) : grant(frame.link, origin, value, heldSpan);
    }
    const whole = !supplier.mode.owned() && loanForm(frame.link.program, supplier.type, supplier.mode.mutable()).whole;
    if (!supplier.carried && !whole && !optionalLoan(frame, supplier)) {
        if (origin === null || !supplier.mode.read() || covers(frame.link.tree, origin, value)) {
            return value;
        }
        // An element or the place behind a loan has an origin of its own.
        const loan = grant(frame.link, origin, value, heldRead);
        return load(frame.link.tree, loan, false);
    }
    const closed = whole ? contentType(frame.link, supplier.type, supplier.mode) : valueType(frame.link, supplier.type);
    let form = readFrom(frame.link, closed, origin, null);
    if (usesOrigin(frame.link, form, true)) {
        // The injected companion names its slots before it enters another constructor.
        const saved = placeType(frame.link.tree, value);
        const row = frame.link.tree.expressions.at(value);
        if (saved === null && whole && origin !== null && is<Invoke>(row)) {
            const callee = frame.link.tree.expressions.at(row.callee);
            if (is<TypeValue>(callee) && frame.link.names.families.changes.count(supplier.type) !== 0) {
                const source = callee.type;
                const exact = objectOrigins(frame.link, supplier.type, form, source);
                return rebound(frame.link, intrinsicRebind, exact, value);
            }
        }
        if (
            saved === null ||
            origin === null ||
            !supplier.carried ||
            frame.link.names.families.changes.count(supplier.type) === 0 ||
            frame.link.names.families.applied(supplier.type)
        ) {
            return value;
        }
        const source = frame.link.plain(saved);
        form = objectOrigins(frame.link, supplier.type, form, source);
    }
    return rebound(frame.link, supplier.mode.owned() ? intrinsicRebindVar : intrinsicRebind, form, value);
}

// Reader[origin_of(rows, names), _]. Null if Mojo infers the origins of the object.
export function suppliedObject(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId | null {
    const target: borrow<Target> = call.target.target;
    const signature = call.target.signature;
    if (!is<Id<InstanceKey>>(target) || !is<CallSignature>(signature) || frame.link.inDevice()) {
        return null;
    }
    const built = frame.link.names.constructors.type(target);
    if (built === null || !infersOrigins(frame.link, target)) {
        return null;
    }
    const rows = suppliersOf(frame.link, reading, call, signature);
    if (inferred(reading, frame, call, rows)) {
        return null;
    }
    const origin = joinedReads(reading, frame, call, rows);
    const offset: uint32 = call.receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const supplier = rowAt(rows, i);
        const position = supplier.input + offset;
        const given = values.at(position);
        const value = supplied(frame, supplier, origin, given);
        values.replace(position, value);
    }
    const source = declaredOwner(frame, call);
    const closed = declaredType(frame.link, source, built);
    if (origin === null) {
        return usesOrigin(frame.link, closed, true) ? null : typeValue(frame.link.tree, closed);
    }
    const named = readFrom(frame.link, closed, origin, null);
    const type = openInput(frame.link, named);
    const exact = storageOrigins(frame.link, built, type);
    return typeValue(frame.link.tree, exact);
}
