import { independentValue } from "../frame/origins.js";
import { projectField } from "./projection.js";
import { grant, Owners } from "./origins.js";
import type { Id } from "@base/identity/id";
import type { Type } from "../../tree/type.js";
import { Declare } from "@core/bodies/statements";
import { runtimeEmptyChange, runtimeKeep } from "../../runtime/catalog.js";
import { copiedParameter, declaredAt, readHeld } from "./declared.js";
import { intrinsicStaticOrigin, intrinsicRebindVar } from "../../tree/intrinsic.js";
import type { Link } from "../frame/link.js";
import { hasStorage } from "../adapters/apply.js";
import { fieldChoice } from "../values/fields.js";
import {
    changesLoans,
    readFrom,
    usesOrigin,
    wildcard,
    loanRecord,
    wholeResult,
    wholeUnion,
    readsLoans,
    valueType,
} from "../types/typing.js";
import {
    Read,
    SharedField,
    Cast,
    Conditional,
    Coalesce,
    Call,
    Projection,
    Field,
    Compare,
    Literal,
    ThroughLoan,
} from "@core/bodies/expressions";
import type { ExpressionKind } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import { AbsentConstant } from "@core/storage/constant";
import type { ClosureId } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import { is } from "@platform/core";
import type { borrow, uint32, mut } from "@platform/core";
import { rowAt, rowCount, type List } from "@platform/list";
import { Callable } from "@program/targets/control/bodies";
import type { Invocation, Storage, Target } from "@program/targets/control/bodies";
import {
    CopyValue,
    FieldPath,
    ArmPath,
    SavedIndex,
    Lend,
    SelectOnly,
    MoveValue,
} from "@program/targets/control/events";
import type { Suspension, Location, Use } from "@program/targets/control/events";
import { kindAbsence, kindUnion, kindArray, kindString, kindList, kindCallable } from "@types/domains/domains";
import { relationEqual } from "@types/domains/operators";
import { type PassingMode, type TypeId, readPassing } from "@types/rows/type-rows";
import { keptType } from "../frame/bindings.js";
import {
    temporaryName,
    binary,
    load,
    method0,
    method1,
    typeValue,
    invoke0,
    reference,
    invoke1,
    take,
    shown,
} from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { exposed, heldNow, heldOf, heldSpan, heldValue, holding, initialized, rebound } from "../frame/held.js";
import type { Reading } from "../frame/source.js";
import { followed, movedOut, onward, still } from "../slots/moved.js";
import { copyLoan, copyValue, readLoan } from "../values/arm.js";
import { constantOperand, declaredPlace } from "../values/constant.js";
import { relation } from "../values/number.js";
import { insideArray, packedLoan } from "../values/packed.js";
import { InputType, typedInput } from "../values/union.js";
import { UnionBase, sharedPlace, armPlace } from "../values/unions.js";
import { fieldAt } from "../../layout/class.js";
import { loanForm, loanMaybe, loanView, loanValue } from "../../layout/loan.js";
import { scalar, dispatched, onlyArm } from "../../layout/union.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import { AbsentLiteral } from "../../tree/literal.js";
import { Invoke, Load, Member, Receiver, Reference, Subscript, Take } from "../../tree/expression.js";
import { absent } from "../../tree/literal.js";
import { operatorAnd, operatorIs, operatorIsNot, operatorOr } from "../../tree/operator.js";
import { Inferred, Assign, Evaluate, Variable } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";

export function selectPlace(reading: Reading, frame: mut<Frame>, place: Location, value: ExpressionId): ExpressionId {
    const root = place.root;
    let type = is<BindingRef>(root) ? reading.body.binding(root).type : frame.link.program.constant(root).type;
    let selected = value;
    let borrowed = false;
    if (is<BindingRef>(root)) {
        borrowed = frame.hasView(root);
    }
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const step = rowAt(place.path, i);
        if (is<FieldPath>(step)) {
            const part =
                i === 0 && is<BindingRef>(root)
                    ? frame.unfinished(root, step.index)
                    : frame.unfinished(selected, step.index);
            selected = part ?? projectField(frame, type, step.index, selected);
            if (!reading.program.types.kind(type).same(kindArray) && !reading.program.types.kind(type).same(kindList)) {
                const mode = fieldAt(reading.program, type, step.index).content;
                borrowed = !mode.owned() && !mode.mutable();
            }
        } else if (is<SharedField>(step)) {
            const sum = new UnionBase(type, selected, borrowed);
            selected = sharedPlace(frame, sum, step, !borrowed);
            borrowed = false;
        } else if (is<SavedIndex>(step)) {
            const saved = step.index;
            const index = is<BindingRef>(saved)
                ? frame.local(saved)
                : constantOperand(frame.link, reading.program, saved);
            const path = frame.packed(selected);
            if (path === null) {
                selected = frame.link.tree.addExpression(new Subscript(selected, index));
            } else {
                const next = insideArray(frame.link, path, index, step.type);
                selected = frame.packedValue(next);
            }
        } else if (is<ArmPath>(step)) {
            const sum = new UnionBase(type, selected, borrowed);
            selected = armPlace(frame.link, sum, step.type);
            borrowed = false;
        } else if (i !== 0 || !is<BindingRef>(root)) {
            // location supplies the exposed binding. Only a nested loan still holds a pointer.
            selected = load(frame.link.tree, selected, null);
        }
        type = is<FieldPath>(step)
            ? step.type
            : is<SharedField>(step)
              ? step.type
              : is<SavedIndex>(step)
                ? step.type
                : is<ArmPath>(step)
                  ? step.type
                  : step.type;
    }
    return selected;
}

// Whether the original serves instead of the copy. Shared has proved that nothing changes it before the call is over.
export function readsOriginal(reading: Reading, frame: Frame, use: Use): boolean {
    const type = reading.body.expression(use.expression).type;
    return (
        use.sourceUnchanged &&
        use.save === null &&
        !use.mode.owned() &&
        !use.mode.mutable() &&
        !frame.link.layout.releasing.requiresPlan(type)
    );
}

// The loan of the place itself in the type that the call wants. A narrower value gets no copy of its own for that.
export function originalRead(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    value: ExpressionId,
    whole: boolean,
): ExpressionId {
    const type = reading.body.expression(use.expression).type;
    const owner = backingOwner(reading, use);
    const target =
        owner === null
            ? new InputType(type, null)
            : new InputType(reading.body.binding(owner).type, reading.body.binding(owner).declared);
    if (whole) {
        const view = reading.program.types.kind(type).same(kindUnion) && readCarrier(reading, frame, use);
        if (type.same(target.type) && !view) {
            return value;
        }
        const payload = copiedRead(reading, frame, type, value, view);
        return typedInput(frame, type, target, true, payload);
    }
    if (type.same(target.type)) {
        return value;
    }
    let place = value;
    if (reading.program.types.kind(type).same(kindUnion) && !readCarrier(reading, frame, use)) {
        place = readLoan(frame, type, loanForm(reading.program, type, false), value);
    }
    return typedInput(frame, type, target, false, place);
}

export function observe(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    const node = reading.body.expression(use.expression);
    const type = node.type;
    const access = use.access;
    if (readsOriginal(reading, frame, use)) {
        return value;
    }
    const path = frame.packed(value);
    if (path !== null) {
        return is<Lend>(access) ? packedLoan(frame.link, path, type) : value;
    }
    if (is<SelectOnly>(access) || is<Lend>(access)) {
        return value;
    }
    const parameter = is<CopyValue>(access) ? readHeld(reading, frame, use.expression) : heldValue;
    if (parameter.parameter !== null) {
        return copiedParameter(frame, type, parameter, value);
    }
    if (frame.link.tree.form(value).textSpan) {
        return copiedRead(reading, frame, type, value, false);
    }
    const lent = reading.program.types.kind(type).same(kindUnion) && readCarrier(reading, frame, use);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = node.kind;
    const named = is<Read>(kind) && is<BindingRef>(kind.root);
    // The join is new storage for an address, not an owner of its payload.
    if ((is<Conditional<Use>>(kind) || is<Coalesce<Use>>(kind)) && readCarrier(reading, frame, use)) {
        return copiedRead(reading, frame, type, value, lent);
    }
    if (lent && (is<CopyValue>(access) || (is<Call<Use, Invocation>>(kind) && reading.program.implicit(type)))) {
        return copiedRead(reading, frame, type, value, true);
    }
    if (!lent && borrowedUnionCall(reading, use) && reading.program.implicit(type)) {
        return copiedRead(reading, frame, type, value, false);
    }
    if (node.place === null && !named) {
        return onward(frame.link, type, value);
    }
    if (is<MoveValue>(access)) {
        return takeOwner(reading, frame, use, value);
    }
    return copiedRead(reading, frame, type, value, lent);
}

export function copiedRead(
    reading: Reading,
    frame: mut<Frame>,
    type: TypeId,
    value: ExpressionId,
    lent: boolean,
): ExpressionId {
    if (lent && reading.program.types.kind(type).same(kindUnion)) {
        const form = loanForm(reading.program, type, false);
        if (!form.same(loanValue)) {
            return copyLoan(frame, type, form, value);
        }
    }
    return copyValue(frame.link, type, value);
}

export function save(reading: Reading, frame: mut<Frame>, id: BindingRef, value: ExpressionId): ExpressionId {
    settle(reading, frame, id, value);
    return frame.local(id);
}

// Keep an evaluated operand before subsequent native preparation. Preserve its place or selected save. A final transfer still belongs to the consumer.
export function earlier(
    reading: Reading,
    frame: mut<Frame>,
    start: uint32,
    use: Use,
    value: ExpressionId,
): ExpressionId {
    // A later operand can take the owner that this one copies.
    const copied =
        use.mode.owned() && is<CopyValue>(use.access) && !still(frame.link.program, deliveredType(reading, use));
    if (
        frame.written() === start ||
        use.save !== null ||
        (reading.body.place(use) !== null && !copied) ||
        frame.link.tree.keptIn(value) !== null
    ) {
        return value;
    }
    const row = frame.link.tree.expressions.at(value);
    const form = frame.link.tree.form(value);
    if (form.literal || form.place.followed || is<Take>(row) || is<AbsentLiteral>(row)) {
        return value;
    }
    if (
        use.mode.mutable() ||
        readCarrier(reading, frame, use) ||
        (use.mode.read() && standing(frame.link.tree, value))
    ) {
        return called(frame, deliveredType(reading, use), use.mode, start, value);
    }
    const named = frame.answered(start, value);
    return use.mode.owned() && !still(frame.link.program, deliveredType(reading, use))
        ? take(frame.link.tree, named)
        : named;
}

// A later operand can take a sibling and consume the record, leaving this field in a new local.
export function splitRead(reading: Reading, frame: mut<Frame>, use: Use): ExpressionId | null {
    if (
        frame.unfinishedParts() === 0 ||
        use.save !== null ||
        use.mode.owned() ||
        !(is<Lend>(use.access) || is<SelectOnly>(use.access) || readsOriginal(reading, frame, use))
    ) {
        return null;
    }
    const place: borrow<Location | null> = reading.body.expression(use.expression).place;
    if (place === null || !is<BindingRef>(place.root) || rowCount(place.path) === 0) {
        return null;
    }
    const first = rowAt(place.path, 0);
    if (!is<FieldPath>(first) || frame.unfinished(place.root, first.index) === null) {
        return null;
    }
    for (let i: uint32 = 1; i < rowCount(place.path); i += 1) {
        const step = rowAt(place.path, i);
        if (!is<FieldPath>(step)) {
            return null;
        }
    }
    return location(reading, frame, place);
}

export function beforeParts(
    reading: Reading,
    frame: mut<Frame>,
    start: uint32,
    parts: List<Use>,
    items: mut<IdList<Expression>>,
): void {
    if (frame.written() === start) {
        return;
    }
    for (let i = items.count(); i > 0; i -= 1) {
        const position = i - 1;
        const input = rowAt(parts, position);
        const item = items.at(position);
        items.replace(position, earlier(reading, frame, start, input, item));
    }
}

// A value without a place of its own and without an existing loan in it.
function owned(link: Link, value: ExpressionId): boolean {
    const form = link.tree.form(value);
    return !form.textSpan && form.place.projection === null && !hasStorage(link, value);
}

// The call runs before the ends that follow it, so its result gets a name in front of them.
export function called(
    frame: mut<Frame>,
    type: TypeId,
    mode: PassingMode,
    start: uint32,
    value: ExpressionId,
): ExpressionId {
    if (frame.written() === start) {
        return value;
    }
    const held = heldNow(frame.link, value, type, mode);
    if (mode.read() && !held.same(heldValue) && owned(frame.link, value)) {
        // The result of a call owns its value. Name the value before a loan of it.
        return frame.answered(start, value);
    }
    const given = holding(frame.link, value, held);
    const name = frame.answered(start, given);
    if (name.same(given)) {
        return value;
    }
    const place = exposed(frame.link, name, held);
    return mode.owned() && !still(frame.link.program, type) ? take(frame.link.tree, place) : place;
}

// The loan is never put anywhere else, and its place needs no new evaluation.
function staysPlace(reading: Reading, frame: Frame, id: BindingRef, value: ExpressionId): boolean {
    const row = reading.body.binding(id);
    const form = frame.link.tree.form(value);
    return (
        (row.temporary || row.declaration === null || !row.mutable || row.mode.mutable()) &&
        frame.outer.at(id.position) === 0 &&
        !frame.link.inDevice() &&
        (form.place.followed || form.place.projection !== null || standing(frame.link.tree, value))
    );
}

// An element or a field of a place that has a name. A native reference selects it once.
function standing(tree: Tree, value: ExpressionId): boolean {
    let at = value;
    while (true) {
        const row = tree.expressions.at(at);
        if (is<Subscript>(row)) {
            at = row.value;
            continue;
        }
        if (is<Member>(row)) {
            at = row.value;
            continue;
        }
        if (is<Invoke>(row)) {
            const callee = tree.expressions.at(row.callee);
            if (!row.byReference || !is<Member>(callee)) {
                return false;
            }
            at = callee.value;
            continue;
        }
        return is<Reference>(row) || is<Receiver>(row) || is<Load>(row);
    }
}

function referenceLocal(frame: mut<Frame>, id: BindingRef, value: ExpressionId): void {
    const local = frame.body.binding(id);
    if (local.temporary && is<Reference | Receiver>(frame.link.tree.expressions.at(value))) {
        frame.bind(id, value);
        return;
    }
    const name = frame.name(id);
    frame.references.replace(id.position, 1);
    frame.link.tree.markLent(name);
    frame.statement(new Inferred(name, value, true));
}

export function lendInitial(
    reading: Reading,
    frame: mut<Frame>,
    id: BindingRef,
    use: Use,
    value: ExpressionId,
): boolean {
    const local = reading.body.binding(id);
    if (
        !local.lendInitial ||
        !(is<CopyValue>(use.access) || (is<Lend>(use.access) && use.mode.read())) ||
        use.save !== null ||
        use.convert !== null ||
        !local.type.same(reading.body.expression(use.expression).type) ||
        frame.kept(id) ||
        frame.body.canSuspend ||
        rowAt(frame.storage, id.position).field !== null ||
        frame.packed(value) !== null ||
        !staysPlace(reading, frame, id, value)
    ) {
        return false;
    }
    const place: borrow<Location | null> = reading.body.expression(use.expression).place;
    if (
        place !== null &&
        is<BindingRef>(place.root) &&
        reading.body.binding(place.root).storage.partial &&
        frame.unfinished(place.root, 0) === null
    ) {
        return false;
    }
    if (reading.program.types.kind(local.type).same(kindUnion) && readCarrier(reading, frame, use)) {
        frame.useView(id, true);
    }

    referenceLocal(frame, id, value);
    return true;
}

// The selected declaration supplies the only value ever installed in this home.
// Direct construction lets Mojo infer the origins without borrowing the same place twice.
function startsFilled(frame: Frame, id: BindingRef): boolean {
    if (
        frame.body.canSuspend ||
        rowCount(frame.catching) !== 0 ||
        frame.declared(id) ||
        frame.outer.at(id.position) !== 0
    ) {
        return false;
    }
    const local = frame.body.binding(id);
    const declaration = local.declaration;
    if (declaration === null || !local.mode.owned() || !loanRecord(frame.link, local.type)) {
        return false;
    }
    const statement = frame.body.statement(declaration);
    return (
        is<Declare<Use>>(statement.kind) &&
        statement.kind.initial !== null &&
        frame.link.names.records.order(frame.body).refilled.at(id.position) === 0
    );
}

// Only a fixed local with a single fill can use its known backing at the reservation.
function reservedOrigin(
    reading: Reading,
    frame: mut<Frame>,
    id: BindingRef,
    span: boolean,
    callback: boolean,
): Id<Type> | null {
    const binding = reading.body.binding(id);
    const form = rowAt(frame.storage, id.position);
    if (
        form.field !== null ||
        frame.outer.at(id.position) !== 0 ||
        frame.link.names.records.order(frame.body).refilled.at(id.position) !== 0
    ) {
        return null;
    }
    if (frame.body.canSuspend) {
        if (
            (!frame.kept(id) && binding.declaration === null) ||
            (!span &&
                !(
                    binding.mode.owned() &&
                    loanRecord(frame.link, binding.type) &&
                    readsLoans(frame.link, binding.type) &&
                    !changesLoans(frame.link, binding.type)
                ))
        ) {
            return null;
        }
    } else if (binding.mutable || !callback || !form.guarded || !binding.mode.owned()) {
        return null;
    }
    let owners = new Owners(readPassing);
    return owners.entry(reading, frame, id);
}

// Without the name that `save` gives, so that a local that nothing reads has no name in the output.
export function settle(reading: Reading, frame: mut<Frame>, id: BindingRef, value: ExpressionId): void {
    const binding = reading.body.binding(id);
    const form = rowAt(frame.storage, id.position);
    const type = form.type;
    if (type === null) {
        frame.bind(id, value);
        return;
    }
    const held = heldOf(frame.link, binding.declared, binding.type, binding.mode);
    const field = form.field;
    const guarded = form.guarded;
    if (
        field === null &&
        !frame.kept(id) &&
        !(frame.body.canSuspend && binding.declaration !== null) &&
        !held.same(heldValue) &&
        !(held.same(heldSpan) && frame.link.tree.form(value).textSpan) &&
        frame.link.tree.loanOf(value) === null &&
        staysPlace(reading, frame, id, value)
    ) {
        // A reference leaves no extra pointer to keep the owner alive, and no span of bytes that a use of the list ends.
        referenceLocal(frame, id, value);
        return;
    }
    const callable = reading.program.types.kind(binding.type).same(kindCallable);
    const typed = field !== null || frame.kept(id) || frame.outer.at(id.position) !== 0;
    const callback = typed && callable && readsLoans(frame.link, binding.type);
    const entry = reservedOrigin(reading, frame, id, held.same(heldSpan), callback);
    let given: ExpressionId;
    if (entry !== null && held.same(heldSpan)) {
        given = grant(frame.link, entry, value, heldSpan);
    } else if (callback || entry !== null) {
        const stored = valueType(frame.link, binding.type);
        const supplied = entry === null ? stored : readFrom(frame.link, stored, entry, null);
        given = rebound(frame.link, intrinsicRebindVar, supplied, value);
    } else {
        given = holding(frame.link, value, held);
    }
    if (field === null && guarded && startsFilled(frame, id)) {
        const keep = frame.link.runtime(runtimeKeep);
        const constructor = reference(frame.link.tree, keep);
        const initial = invoke1(frame.link.tree, constructor, given);
        const name = frame.name(id);
        frame.statement(new Inferred(name, initial, false));
        return;
    }
    if (
        field === null &&
        frame.outer.at(id.position) === 0 &&
        (frame.kept(id) || (frame.body.canSuspend && binding.declaration !== null))
    ) {
        reserveWithOrigin(frame, id, entry);
    }
    if (frame.kept(id)) {
        const place = frame.home(id);
        const fill = method1(frame.link.tree, place, "fill", given);
        frame.statement(new Evaluate(fill, true));
    } else if (field !== null || frame.outer.at(id.position) !== 0) {
        const place = frame.home(id);
        frame.statement(new Assign(place, given));
    } else {
        const name = frame.name(id);
        if (held.parameter !== null) {
            frame.link.tree.markLoan(name, held.parameter);
        }
        // Mojo infers no type from None alone.
        const empty = is<AbsentLiteral>(frame.link.tree.expressions.at(given));
        if (!held.same(heldValue)) {
            // A second element of the same list can be lent to the same call. Mojo refuses that for a tracked origin.
            const plain = binding.mode.mutable() && !frame.link.inDevice();
            frame.statement(plain ? new Variable(name, type, given) : new Inferred(name, given, false));
        } else if (
            !empty &&
            ((binding.mode.mutable() && loanForm(reading.program, binding.type, true).same(loanView)) ||
                (binding.mode.owned() && loanRecord(frame.link, binding.type)) ||
                (binding.mode.read() &&
                    (fieldChoice(frame.link, binding.type) ||
                        loanForm(reading.program, binding.type, false).same(loanMaybe))))
        ) {
            frame.statement(new Inferred(name, given, false));
        } else {
            let exact = type;
            const replaced =
                binding.mutable && frame.link.names.records.order(frame.body).refilled.at(id.position) !== 0;
            if (
                empty &&
                replaced &&
                binding.mode.owned() &&
                !frame.body.canSuspend &&
                usesOrigin(frame.link, type, false) &&
                !usesOrigin(frame.link, type, true)
            ) {
                let owners = new Owners(readPassing);
                const read = owners.entry(reading, frame, id);
                if (read !== null) {
                    exact = readFrom(frame.link, type, read, null);
                    frame.link.tree.markExact(name, exact);
                }
            }
            if (empty && !replaced && wildcard(frame.link, type)) {
                const none = frame.link.runtimeType(runtimeEmptyChange);
                const read = frame.link.plain(intrinsicStaticOrigin);
                exact = readFrom(frame.link, type, read, none);
            }
            const declared = initialized(frame.link, name, exact, given, replaced);
            frame.statement(declared);
        }
    }
}

export function location(reading: Reading, frame: mut<Frame>, place: Location): ExpressionId {
    const root = place.root;
    if (is<BindingRef>(root)) {
        const value = frame.local(root);
        return selectPlace(reading, frame, place, value);
    }
    const value = declaredPlace(frame, root, true);
    return selectPlace(reading, frame, place, value);
}

export function borrowedUnionCall(reading: Reading, use: Use): boolean {
    const node = reading.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = node.kind;
    if (!is<Call<Use, Invocation>>(kind) || !reading.program.types.kind(node.type).same(kindUnion)) {
        return false;
    }
    const signature = kind.target.signature;
    return is<CallSignature>(signature) && signature.content.read();
}

export function readCarrier(reading: Reading, frame: Frame, use: Use): boolean {
    return sourceRead(reading, frame, use, true);
}

function sourceRead(reading: Reading, frame: Frame, use: Use, view: boolean): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    if (is<Read>(kind) && is<BindingRef>(kind.root)) {
        return view ? frame.hasView(kind.root) : reading.body.binding(kind.root).mode.read();
    }
    if (is<Cast<Use>>(kind)) {
        return !kind.value.mode.owned() && !kind.value.mode.mutable();
    }
    if (is<Conditional<Use>>(kind)) {
        return !kind.yes.mode.owned() && !kind.yes.mode.mutable();
    }
    if (is<Coalesce<Use>>(kind)) {
        return !kind.fallback.mode.owned() && !kind.fallback.mode.mutable();
    }
    if (is<Call<Use, Invocation>>(kind)) {
        const signature = kind.target.signature;
        if (is<CallSignature>(signature)) {
            const body = frame.link.layout.directBody(kind.target);
            return (
                signature.content.read() &&
                (!view || !wholeResult(frame.link, body, signature.result, signature.content))
            );
        }
        const target: borrow<Target> = kind.target.target;
        return is<Callable>(target) && reading.program.types.resultBinding(signature).access.read();
    }
    if (is<Projection<Use>>(kind) && is<ThroughLoan>(kind.part)) {
        return sourceRead(reading, frame, kind.base, view);
    }
    if (is<Projection<Use>>(kind) && is<Field>(kind.part)) {
        const parent = reading.body.expression(kind.base.expression).type;
        const domain = reading.program.types.kind(parent);
        if (!domain.same(kindArray) && !domain.same(kindList)) {
            const mode = fieldAt(reading.program, parent, kind.part.position).content;
            return !mode.owned() && !mode.mutable();
        }
    }
    return false;
}

export function reserveBackings(reading: Reading, frame: mut<Frame>, use: Use | null): void {
    if (use === null || use.mode.owned() || readsOriginal(reading, frame, use)) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(use.support); i += 1) {
        const root = rowAt(use.support, i).backing.root;
        if (!is<BindingRef>(root) || !reading.body.binding(root).mode.owned()) {
            continue;
        }
        // The joined loan names this owner on every way, so that Mojo wants a value in it on every way.
        reserveHome(frame, root);
    }
}

export function savedOperand(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    id: BindingRef,
    value: ExpressionId,
): ExpressionId {
    const binding = reading.body.binding(id);
    const held = heldOf(frame.link, binding.declared, binding.type, binding.mode);
    let place = value;
    const row = frame.link.tree.expressions.at(value);
    const local = is<Take>(row) ? row.place : value;
    if (
        binding.mode.owned() &&
        binding.name === null &&
        !binding.mutable &&
        (is<Take>(row) || scalar(reading.program.types.kind(binding.type))) &&
        temporaryName(frame.link.tree, local) &&
        binding.type.same(reading.body.expression(use.expression).type)
    ) {
        const home = rowAt(frame.storage, id.position);
        const needs: borrow<Storage> = binding.storage;
        if (
            home.field === null &&
            !home.guarded &&
            !home.explicitEnd &&
            frame.outer.at(id.position) === 0 &&
            !needs.captured &&
            !needs.conditional &&
            !needs.partial &&
            !needs.sharedCell &&
            !needs.addressRequired &&
            !needs.suspended &&
            !needs.requiresBacking &&
            !needs.escapes
        ) {
            frame.bind(id, local);
            return local;
        }
    }
    const fresh = is<CopyValue>(use.access) || is<MoveValue>(use.access);
    const sum =
        !binding.mode.owned() && !binding.mode.mutable() && reading.program.types.kind(binding.type).same(kindUnion);
    if (fresh && (!held.same(heldValue) || sum)) {
        place = loanBacking(reading, frame, use, value);
    }
    if (sum || (!binding.mode.owned() && dispatched(reading.program.types.kind(binding.type)))) {
        const owner = backingOwner(reading, use);
        const source = owner === null ? reading.body.expression(use.expression).type : reading.body.binding(owner).type;
        if (reading.program.types.kind(source).same(kindUnion) && (fresh || !readCarrier(reading, frame, use))) {
            if (wholeLocal(reading, frame, id, source, place)) {
                return frame.local(id);
            }
            const form = loanForm(reading.program, source, false);
            place = readLoan(frame, source, form, place);
        }
        place = typedInput(frame, source, new InputType(binding.type, binding.declared), false, place);
    }
    return saveOperand(reading, frame, use, id, place);
}

function saveOperand(reading: Reading, frame: mut<Frame>, use: Use, id: BindingRef, value: ExpressionId): ExpressionId {
    const binding = reading.body.binding(id);
    if (
        frame.kept(id) &&
        binding.mode.owned() &&
        !binding.mutable &&
        rowAt(frame.storage, id.position).field === null &&
        frame.outer.at(id.position) === 0 &&
        frame.link.layout.reads(binding.type) &&
        binding.type.same(reading.body.expression(use.expression).type) &&
        frame.link.names.records.order(frame.body).refilled.at(id.position) === 0 &&
        independentValue(frame.link, reading.body, use)
    ) {
        const origin = frame.link.plain(intrinsicStaticOrigin);
        reserveWithOrigin(frame, id, origin);
    }
    return save(reading, frame, id, value);
}

export function reserveHome(frame: mut<Frame>, root: BindingRef): void {
    reserveWithOrigin(frame, root, null);
}

function reserveWithOrigin(frame: mut<Frame>, root: BindingRef, entry: Id<Type> | null): void {
    const form = rowAt(frame.storage, root.position);
    const type = form.type;
    const guarded = form.guarded;
    const arrow = form.arrow;
    if (type === null || !frame.reserve(root)) {
        return;
    }
    const row = frame.body.binding(root);
    const stored = guarded ? type : keptType(frame.link, row, arrow);
    const container = entry === null ? stored : readFrom(frame.link, stored, entry, null);
    const name = frame.name(root);
    const make = typeValue(frame.link.tree, container);
    const empty = invoke0(frame.link.tree, make);
    if (frame.body.canSuspend || guarded || rowCount(frame.catching) !== 0) {
        frame.prepend(root, new Variable(name, container, empty));
    } else {
        frame.statement(new Variable(name, container, empty));
    }
}

export function loanBacking(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    const owner = backingOwner(reading, use);
    if (owner === null) {
        const source = reading.body.expression(use.expression).type;
        const address =
            is<Lend>(use.access) && owned(frame.link, value) && !loanForm(reading.program, source, false).whole;
        return use.save === null && !address ? value : frame.temporary(value, false);
    }
    const type = reading.body.expression(use.expression).type;
    const slot = reading.body.binding(owner);
    const target = slot.type;
    const place = typedInput(frame, type, new InputType(target, slot.declared), true, value);
    // An addressless value still needs its backing when the reader takes a pointer.
    if (
        use.save === null &&
        !frame.link.layout.releasing.requiresPlan(target) &&
        (!owned(frame.link, place) || loanForm(reading.program, target, use.mode.mutable()).whole)
    ) {
        frame.bind(owner, place);
        return place;
    }
    return saveOperand(reading, frame, use, owner, place);
}

export function backingOwner(reading: Reading, use: Use): BindingRef | null {
    const lends = is<Lend>(use.access);
    if (use.mode.owned() || !(lends || is<CopyValue>(use.access) || is<MoveValue>(use.access))) {
        return null;
    }
    const backing: borrow<Location | null> = use.wholeBacking;
    const saved = use.save;
    if (
        backing !== null &&
        is<BindingRef>(backing.root) &&
        (saved === null || backing.root.position !== saved.position) &&
        rowCount(backing.path) === 0 &&
        reading.body.binding(backing.root).mode.owned() &&
        (!lends || (reading.body.binding(backing.root).temporary && !use.sourceUnchanged))
    ) {
        return backing.root;
    }
    return null;
}

export function takeOwner(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    const node = reading.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = node.kind;
    const place: borrow<Location | null> = node.place;
    const armed = place !== null && rowCount(place.path) === 1 && is<ArmPath>(rowAt(place.path, 0));
    let root: BindingRef | null = null;
    if (is<Read>(kind) && is<BindingRef>(kind.root)) {
        root = kind.root;
    } else if (place !== null && (armed || rowCount(place.path) === 0) && is<BindingRef>(place.root)) {
        root = place.root;
    }
    if (root !== null && frame.kept(root)) {
        const home = frame.home(root);
        const whole = method0(frame.link.tree, home, "take");
        const destination = new InputType(node.type, declaredAt(frame, use.expression));
        // The home holds the type of its declaration, also where a test has excluded arms of it.
        return typedInput(frame, reading.body.binding(root).type, destination, true, whole);
    }
    if (
        place !== null &&
        rowCount(place.path) !== 0 &&
        is<BindingRef>(place.root) &&
        frame.kept(place.root) &&
        !frame.link.layout.releasing.requiresPlan(node.type) &&
        !still(frame.link.program, node.type) &&
        frame.link.hole === null
    ) {
        // A later write cannot tell whether the old value is still there.
        frame.link.hole = node.site;
    }
    return movedOut(frame.link, node.type, value);
}

export function savedType(reading: Reading, use: Use): TypeId | null {
    const saved = use.save === null ? backingOwner(reading, use) : use.save;
    if (saved === null) {
        return null;
    }
    const storage = reading.body.binding(saved);
    const kind = reading.program.types.kind(storage.type);
    return kind.same(kindUnion) || dispatched(kind) ? storage.type : null;
}

export function deliveredType(reading: Reading, use: Use): TypeId {
    return savedType(reading, use) ?? reading.body.expression(use.expression).type;
}

export function deliveredRead(reading: Reading, frame: Frame, use: Use): boolean {
    return deliveredLoan(reading, frame, use, true);
}

export function borrowedValue(reading: Reading, frame: Frame, use: Use): boolean {
    return deliveredLoan(reading, frame, use, false);
}

function deliveredLoan(reading: Reading, frame: Frame, use: Use, view: boolean): boolean {
    const saved = use.save;
    if (saved !== null) {
        return view ? frame.hasView(saved) : reading.body.binding(saved).mode.read();
    }
    const original = use.sourceUnchanged && !use.mode.owned() && !use.mode.mutable();
    const owner = original ? backingOwner(reading, use) : null;
    if (owner !== null && !reading.body.binding(owner).type.same(reading.body.expression(use.expression).type)) {
        return true;
    }
    return (
        (original || (!is<CopyValue>(use.access) && !is<MoveValue>(use.access))) &&
        sourceRead(reading, frame, use, view)
    );
}

// Bind the original place for a read alias. Its owner and cleanup remain where shared placed them.
export function wholePlace(
    reading: Reading,
    frame: Frame,
    id: BindingRef,
    source: TypeId,
    value: ExpressionId,
): boolean {
    const binding = reading.body.binding(id);
    if (
        !binding.mode.read() ||
        !binding.type.same(source) ||
        !reading.program.types.kind(source).same(kindUnion) ||
        !wholeUnion(frame.link, source, frame.link.layout.selected.unions.binding(reading.body.number, id.position)) ||
        frame.kept(id) ||
        reading.body.canSuspend ||
        rowAt(frame.storage, id.position).field !== null ||
        frame.packed(value) !== null ||
        !staysPlace(reading, frame, id, value)
    ) {
        return false;
    }
    return true;
}

export function wholeLocal(
    reading: Reading,
    frame: mut<Frame>,
    id: BindingRef,
    source: TypeId,
    value: ExpressionId,
): boolean {
    if (!wholePlace(reading, frame, id, source, value)) {
        return false;
    }
    frame.useView(id, false);
    referenceLocal(frame, id, value);
    return true;
}

export function readInput(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    const source = deliveredType(reading, use);
    if (!reading.program.types.kind(source).same(kindUnion) || deliveredRead(reading, frame, use)) {
        return value;
    }
    const form = loanForm(reading.program, source, false);
    return readLoan(frame, source, form, value);
}

// A later part can fail, and the end of the unfinished object then takes this part by its own name.
export function partName(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    position: uint32,
    value: ExpressionId,
): ExpressionId {
    const home = reading.body.binding(receiver);
    const field = fieldAt(reading.program, home.type, position);
    if (
        !home.storage.partial ||
        !field.content.owned() ||
        !frame.link.layout.releasing.requiresPlan(field.type) ||
        frame.packed(value) !== null
    ) {
        return value;
    }
    const name = frame.buildPart(receiver, position, value);
    return take(frame.link.tree, name);
}

// `x is not None and x.value()[] == "one"`: the loan of a value that can be absent, against a value.
export function presentCompare(
    reading: Reading,
    frame: mut<Frame>,
    node: Compare<Use>,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId | null {
    const source: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
        node.left.expression,
    ).kind;
    // A label test reads the subject by its name, and the name keeps the type with `null`.
    const named = node.left.save === null && is<Read>(source) && is<BindingRef>(source.root) ? source.root : null;
    const type = named === null ? deliveredType(reading, node.left) : reading.body.binding(named).type;
    const arm = onlyArm(reading.program, type);
    const operand = reading.body.expression(node.right.expression);
    const literal: borrow<ExpressionKind<Use, Invocation, Suspension>> = operand.kind;
    // A literal is written as its value also where its checked type has `null` as an arm.
    const fixed = is<Literal>(literal) && !is<AbsentConstant>(reading.program.value(literal.constant));
    if (
        arm === null ||
        (!fixed && onlyArm(reading.program, operand.type) !== null) ||
        reading.program.types.kind(operand.type).same(kindAbsence) ||
        !deliveredRead(reading, frame, node.left) ||
        loanForm(reading.program, arm, false).whole
    ) {
        return null;
    }
    const equal = node.relation.same(relationEqual);
    const once = followed(frame.link.tree, left) ? left : frame.temporary(left, false);
    const none = frame.link.tree.addExpression(absent);
    const there = binary(frame.link.tree, equal ? operatorIsNot : operatorIs, once, none);
    const pointer = shown(frame.link.tree, once, "value");
    const place = reading.program.types.kind(arm).same(kindString) ? pointer : load(frame.link.tree, pointer, false);
    const same = binary(frame.link.tree, relation(node.relation), place, right);
    return binary(frame.link.tree, equal ? operatorAnd : operatorOr, there, same);
}

// The arrow behind a callee whose every use is a direct call.
export function directCallee(reading: Reading, frame: Frame, call: Call<Use, Invocation>): ClosureId | null {
    const callee: borrow<Use | null> = call.callee;
    if (!is<Callable>(call.target.target) || callee === null) {
        return null;
    }
    const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(callee.expression).kind;
    return is<Read>(read) && is<BindingRef>(read.root) ? frame.arrow(read.root) : null;
}
