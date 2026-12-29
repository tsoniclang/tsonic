import type { OperationId } from "@core/operations/operation";
import { Id } from "@base/identity/id";
import { Borrow } from "@core/operations/transfer";
import { Bound } from "@core/operations/compute";
import type { OperationRow } from "@core/operations/operation";
import type { Constant } from "@core/storage/constant";
import type { Field } from "@core/storage/layout";
import type { ModuleConstantId } from "@core/storage/key";
import { ArmStep, ElementStep, FieldStep, type PlaceId, SharedStep, type Step, TargetStep } from "@core/storage/place";
import { CaptureSlot, type Slot, type SlotId } from "@core/storage/slot";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { kindArray, kindString } from "@types/domains/domains";
import { ownedPassing, type PassingMode, readPassing, type TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldName } from "../../layout/class.js";
import { homeKept, homeStatic } from "../../layout/constant.js";
import {
    type LoanForm,
    loanForm,
    loanMaybe,
    loanPointer,
    loanUnion,
    loanValue,
    loanView,
    loanWide,
} from "../../layout/loan.js";
import { absence, armTag, onlyArm } from "../../layout/union.js";
import {
    runtimeAcknowledgedindex,
    runtimeLendmaybe,
    runtimeLendmaybebox,
    runtimeLoanarm,
    runtimeLoanwide,
    runtimeReadview,
    runtimeUnionarm,
} from "../../runtime/catalog.js";
import type { Landing } from "../../selection/position.js";
import type { Verified } from "@core/bodies/verified";
import { Choice, type Expression } from "../../tree/expression.js";
import { intrinsicInt, intrinsicPointer } from "../../tree/intrinsic.js";
import { Subscript } from "../../tree/expression.js";
import { absent, IntegerLiteral } from "../../tree/literal.js";
import { positionIndex, positionTag } from "./position.js";
import { operatorAnd, operatorEqual } from "../../tree/operator.js";
import { fieldChoice, fieldValue, scheduledBox } from "./fields.js";
import { nativeChoice, readChoice, recordChoice, testChoice } from "./choice.js";
import { viewed } from "../adapters/view.js";
import { applied, runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { deviceLoan, deviceRead } from "../adapters/checks.js";
import { constantLoan, constantValue, inMemory, kept, textPlace } from "./constant.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke1,
    load,
    member,
    method0,
    named,
    reference,
} from "../frame/expression.js";
import { behind, type Frame, heldAs, heldChange, heldRead, holding, literal } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { insideArray, insideField, packedLoan, PackedValue, storedField } from "./packed.js";
import { armType, loanType } from "../types/typing.js";

// A place after some of its steps: the expression, the type of what is there, and whether that is a value or a loan. A loan that
// is a pointer is the place behind it.
export class Spot implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly type: TypeId;
    readonly content: PassingMode;

    readonly packed: PackedValue | null;

    constructor(value: ExpressionId | PackedValue, type: TypeId, content: PassingMode) {
        this.packed = is<PackedValue>(value) ? value : null;
        this.value = is<PackedValue>(value) ? value.value : value;
        this.type = type;
        this.content = content;
    }
}

// §§33.4 and 36. Use only the producer's path shape. Its operands
// are callee slots, so take the actual owner and index from the frame.
function routeSpot(frame: mut<Frame>, source: Source, landing: Landing, offset: uint32, saved: ExpressionId): Spot {
    const owner = frame.link.names.elements.positions.owner(landing, offset);
    const route = frame.link.names.elements.positions.returns.route(landing.paths, offset);
    const producer: borrow<Verified> = source.program.instance(route.producer).code;
    const steps = producer.body.place(route.place).steps;
    let component: uint32 = 0;
    let spot = new Spot(frame.variable(owner), source.slot(owner).type, ownedPassing);
    for (let i: uint32 = 1; i < steps.count; i += 1) {
        const step = producer.body.step(producer.body.at(steps, i));
        if (is<FieldStep>(step)) {
            spot = field(frame.link, source, spot, step.position);
        } else if (is<ArmStep>(step)) {
            spot = arm(frame.link, spot, step.type);
        } else if (is<ElementStep>(step)) {
            const index = positionIndex(frame.link, landing.paths, saved, component);
            component += 1;
            const at = plainIndex(frame.link, index);
            const path = spot.packed;
            const value: ExpressionId | PackedValue =
                path === null
                    ? frame.link.tree.expressions.add(new Subscript(spot.value, at))
                    : insideArray(frame.link, path, at, step.type);
            spot = new Spot(value, step.type, ownedPassing);
        } else {
            throw new Error("Unknown step in a saved position");
        }
    }
    const body = frame.link.layout.bodies.instance(route.producer);
    return checkedAddress(frame.link, spot, body, null, route.place);
}

// A saved route already identifies its producer place. A local borrow must
// also match the operation that requested the address.
function checkedAddress(
    link: mut<Link>,
    spot: Spot,
    body: uint32,
    operation: OperationId | null,
    place: PlaceId,
): Spot {
    const path = spot.packed;
    if (path === null) {
        return spot;
    }
    for (let i: uint32 = 0; i < link.program.addressCount(body); i += 1) {
        const proof = link.program.address(body, i);
        if (!proof.place.same(place) || (operation !== null && !proof.operation.same(operation))) {
            continue;
        }
        const value = packedLoan(link, path, spot.type);
        return new Spot(value, spot.type, spot.content);
    }
    throw new Error("A packed loan needs a checked address demand");
}

function projected(frame: mut<Frame>, source: Source, slot: SlotId, landing: Landing): Spot {
    const row = source.slot(slot);
    const saved = frame.variable(slot);
    const paths = landing.paths;
    const key = positionTag(frame.link, paths, saved);
    const pointer = paths.count > 1 && !loanForm(source.program, row.type, row.content.mutable()).whole;
    let selected: ExpressionId | null = null;
    for (let i = paths.count; i > 0; i -= 1) {
        const spot = routeSpot(frame, source, landing, i - 1, saved);
        let view = lentSpot(frame.link, spot, row.content);
        if (pointer) {
            const address = frame.link.tree.expressions.add(intrinsicPointer);
            const to = named(frame.link.tree, "to", view);
            view = invoke1(frame.link.tree, address, to);
        }
        if (selected === null) {
            selected = view;
        } else {
            const tag = integer(frame.link.tree, i - 1);
            const choose = binary(frame.link.tree, operatorEqual, key, tag);
            selected = frame.link.tree.expressions.add(new Choice(choose, view, selected));
        }
    }
    if (selected === null) {
        throw new Error("A returned position needs an owner");
    }
    const value = pointer ? load(frame.link.tree, selected, row.content.mutable()) : selected;
    return new Spot(value, row.type, row.content);
}

// What is in a slot.
export function slotSpot(frame: mut<Frame>, source: Source, slot: SlotId): Spot {
    const row = source.slot(slot);
    if (frame.link.gpu.device !== null && is<CaptureSlot>(row.role)) {
        return new Spot(frame.variable(slot), row.type, ownedPassing);
    }
    if (source.nested(slot)) {
        return new Spot(frame.next(), row.type, row.content);
    }
    const landing = frame.link.names.elements.positions.landing(source.body, slot);
    if (landing !== null) {
        return projected(frame, source, slot, landing);
    }
    const named = source.named(slot);
    if (named === null) {
        return new Spot(frame.variable(slot), row.type, row.content);
    }
    const place = accessSpot(frame, source, named, source.place(named).steps.count, row.content);
    // An implicit copy omitted by the verifier still has an owned slot. Its only user lends the original place.
    if (row.content.owned()) {
        return place;
    }
    return new Spot(lentSpot(frame.link, place, row.content), row.type, row.content);
}

export function slotValue(frame: mut<Frame>, source: Source, slot: SlotId): ExpressionId {
    return slotSpot(frame, source, slot).value;
}

export function placeSpot(frame: mut<Frame>, source: Source, id: PlaceId): Spot {
    const op = source.code.body.row(frame.current).operation;
    const access = is<Borrow>(op) && op.place.same(id) ? op.access : ownedPassing;
    return accessSpot(frame, source, id, source.place(id).steps.count, access);
}

export function placeUntil(frame: mut<Frame>, source: Source, id: PlaceId, count: uint32): Spot {
    return accessSpot(frame, source, id, count, ownedPassing);
}

function accessSpot(frame: mut<Frame>, source: Source, id: PlaceId, count: uint32, access: PassingMode): Spot {
    const result = projection(frame, source, id, count);
    const test = result.valid;
    const op = source.code.body.row(frame.current).operation;
    const spot =
        is<Borrow>(op) && op.place.same(id)
            ? checkedAddress(frame.link, result.spot, source.body, frame.current, id)
            : result.spot;
    if (test === null) {
        return spot;
    }
    const needsPlace =
        !access.owned() &&
        !frame.link.gpu.registerRead(spot.type, access) &&
        !loanForm(source.program, spot.type, access.mutable()).same(loanValue);
    const value = needsPlace
        ? deviceLoan(frame, spot.type, spot.value, test, access.mutable())
        : deviceRead(frame, spot.type, spot.value, test);
    return new Spot(value, spot.type, spot.content);
}

// Keep the native projection unevaluated until its consumer selects a read, loan or store.
export class Projection implements ImplicitlyCopyable {
    readonly spot: Spot;
    readonly valid: ExpressionId | null;

    constructor(spot: Spot, valid: ExpressionId | null) {
        this.spot = spot;
        this.valid = valid;
    }
}

export function projection(frame: mut<Frame>, source: Source, id: PlaceId, count: uint32): Projection {
    const place = source.place(id);
    const root = place.root;
    let home: Spot | null = null;
    if (is<Id<Slot>>(root) && count !== 0) {
        const first = source.code.body.step(source.code.body.at(place.steps, 0));
        if (is<FieldStep>(first)) {
            const component = frame.component(root, first.position);
            if (component !== null) {
                const row = fieldAt(source.program, source.slot(root).type, first.position);
                const held = heldAs(frame.link, row.type, row.content);
                home = new Spot(behind(frame.link.tree, component, held), row.type, row.content);
            }
        }
    }
    let spot = home ?? (is<Id<Slot>>(root) ? slotSpot(frame, source, root) : constantSpot(frame, source, root));
    const device = frame.link.gpu.device;
    let valid: ExpressionId | null = null;
    for (let position: uint32 = home === null ? 0 : 1; position < count; position += 1) {
        const step = source.code.body.step(source.code.body.at(place.steps, position));
        if (device !== null && is<ElementStep>(step) && step.bound !== null) {
            const saved = frame.link.gpu.bounds.lookup(device, step.bound);
            if (saved !== null) {
                const test = new Id<Expression>(saved);
                valid = valid === null ? test : binary(frame.link.tree, operatorAnd, valid, test);
            }
        }
        spot = after(frame, source, spot, step);
    }
    return new Projection(spot, valid);
}

export function placeValue(frame: mut<Frame>, source: Source, id: PlaceId): ExpressionId {
    return placeSpot(frame, source, id).value;
}

function constantSpot(frame: mut<Frame>, source: Source, root: ModuleConstantId): Spot {
    const row = source.program.constant(root);
    // A device-only reference has no host binding. Feature and failure texts belong to the checked operation.
    if (frame.link.gpu.device !== null) {
        const value = source.program.types.kind(row.type).same(kindString)
            ? constantValue(frame.link, source.program, row.value)
            : constantLoan(frame, source.program, row.value, row.type, false);
        return new Spot(value, row.type, ownedPassing);
    }
    const home = frame.link.layout.bits.home(source.program, row.value);
    const binding = frame.link.constant(root);
    if (home.same(homeKept)) {
        return new Spot(kept(frame, binding, row.value, row.type), row.type, ownedPassing);
    }
    let value = home.same(homeStatic) ? inMemory(frame.link, binding) : reference(frame.link.tree, binding);
    if (frame.link.text(binding)) {
        value = textPlace(frame, row.value, row.type, value);
    }
    return new Spot(value, row.type, ownedPassing);
}

function after(frame: mut<Frame>, source: Source, spot: Spot, step: Step): Spot {
    // Behind a loan for change is the owner itself.
    if (is<TargetStep>(step)) {
        return new Spot(spot.value, step.type, spot.content.mutable() ? ownedPassing : spot.content);
    }
    if (is<FieldStep>(step)) {
        return field(frame.link, source, spot, step.position);
    }
    if (is<ArmStep>(step)) {
        return arm(frame.link, spot, step.type);
    }
    if (is<ElementStep>(step)) {
        return new Spot(element(frame, source, spot, step), step.type, ownedPassing);
    }
    if (is<SharedStep>(step)) {
        return common(frame, source, spot, step);
    }
    throw new Error("Expected a checked place projection");
}

export function field(link: mut<Link>, source: Source, spot: Spot, position: uint32): Spot {
    const row: Field = fieldAt(source.program, spot.type, position);
    const path = spot.packed;
    if (path !== null) {
        return new Spot(insideField(link, spot.type, path, position, row.type), row.type, ownedPassing);
    }
    const value = member(link.tree, spot.value, fieldName(source.program, spot.type, row.name));
    if (row.content.owned()) {
        return new Spot(storedField(link, spot.type, position, value, row.type), row.type, ownedPassing);
    }
    const change = row.content.mutable();
    const whole = loanForm(source.program, row.type, change).whole;
    return new Spot(whole ? value : load(link.tree, value, change), row.type, row.content);
}

// The index of an element: `Int(i)` for a list and a slice.
function element(frame: mut<Frame>, source: Source, spot: Spot, step: ElementStep): ExpressionId | PackedValue {
    const index = step.index;
    const path = spot.packed;
    if (path !== null) {
        const operand = is<Id<Constant>>(index)
            ? constantValue(frame.link, source.program, index)
            : slotValue(frame, source, index);
        const at = plainIndex(frame.link, operand);
        return insideArray(frame.link, path, at, step.type);
    }
    if (step.bound === null && is<Id<Slot>>(index)) {
        const item = frame.itemAt(index);
        if (item !== null) {
            return item;
        }
    }
    let place = is<Id<Constant>>(index)
        ? constantValue(frame.link, source.program, index)
        : slotValue(frame, source, index);
    if (step.bound !== null && !frame.link.test) {
        const op = source.code.body.row(new Id<OperationRow>(step.bound)).operation;
        if (is<Bound>(op) && op.acknowledged && op.fails) {
            const view = viewed(frame.link, spot.type, spot.value);
            const index = plainIndex(frame.link, place);
            return runtimeCall2(frame.link, runtimeAcknowledgedindex, view, index);
        }
    }
    if (source.program.types.kind(spot.type).same(kindArray)) {
        if (is<IntegerLiteral>(frame.link.tree.expressions.at(place)) && !withinArray(frame.link, spot.type, place)) {
            const type = frame.link.plain(intrinsicInt);
            place = frame.keep(place, type);
        }
    } else if (!literal(frame.link.tree, place)) {
        place = plainIndex(frame.link, place);
    }
    return frame.link.tree.expressions.add(new Subscript(spot.value, place));
}

function plainIndex(link: mut<Link>, place: ExpressionId): ExpressionId {
    const type = link.tree.expressions.add(intrinsicInt);
    return invoke1(link.tree, type, place);
}

// Mojo rejects an out-of-range literal even on a path that never runs.
function withinArray(link: Link, type: TypeId, index: ExpressionId): boolean {
    const value = link.tree.expressions.at(index);
    if (!is<IntegerLiteral>(value)) {
        return false;
    }
    const count = link.program.types.size(link.program.types.extent(type));
    return count !== null && value.high === 0 && value.low < count;
}

// The arm of a stored union, or the loan of it in the loan of a union.
export function arm(link: mut<Link>, spot: Spot, type: TypeId): Spot {
    if (absence(link.program, type)) {
        return new Spot(link.tree.expressions.add(absent), type, ownedPassing);
    }
    if (nativeChoice(link, spot.type)) {
        return new Spot(readChoice(link, spot.type, spot.value, type), type, ownedPassing);
    }
    const only = onlyArm(link.program, spot.type) !== null;
    const form = loanForm(link.program, spot.type, spot.content.mutable());
    // The selected nonempty arm proves presence for both storage forms.
    const stored = spot.content.owned() || !form.whole || form.same(loanValue);
    if (stored) {
        let place = spot.value;
        if (only) {
            place = method0(link.tree, place, "value");
        } else if (recordChoice(link, spot.type)) {
            place = readChoice(link, spot.type, place, type);
        } else if (fieldChoice(link, spot.type)) {
            place = fieldValue(link, place, type);
        } else {
            const inside = armType(link, type);
            const words = member(link.tree, place, "words");
            place = applied(link, runtimeUnionarm, inside, words);
        }
        if (link.layout.boxes.has(type)) {
            place = scheduledBox(link, spot.type) ? method0(link.tree, place, "at") : load(link.tree, place, null);
        }
        return new Spot(place, type, ownedPassing);
    }
    const pointer = !loanForm(link.program, type, false).whole;
    let value = spot.value;
    if (only) {
        value = method0(link.tree, value, "value");
    } else if (fieldChoice(link, spot.type)) {
        value = fieldValue(link, value, type);
    } else {
        const inside = loanType(link, type, false);
        value = applied(link, form.same(loanWide) ? runtimeLoanwide : runtimeLoanarm, inside, value);
    }
    return new Spot(pointer ? load(link.tree, value, false) : value, type, readPassing);
}

// The field that every member has: one branch on the tag. The place is the one behind a pointer to it.
function common(frame: mut<Frame>, source: Source, spot: Spot, step: SharedStep): Spot {
    let result: ExpressionId | null = null;
    const held = spot.content.owned() ? heldChange : heldRead;
    const tag = member(frame.link.tree, spot.value, "tag");
    for (let position: uint32 = 0; position < step.fields.count; position += 1) {
        const row = source.code.body.member(source.code.body.at(step.fields, position));
        const at = row.position;
        if (at === null) {
            throw new Error("A field that only an instance knows");
        }
        const inside = arm(frame.link, spot, row.member);
        const place = field(frame.link, source, inside, at);
        if (!place.content.owned()) {
            throw new Error("Expected a shared field that holds a value");
        }
        const pointer = holding(frame.link, place.value, held);
        if (result === null) {
            result = pointer;
        } else {
            const number = integer(frame.link.tree, armTag(source.program, row.member));
            const test =
                !spot.content.read() && recordChoice(frame.link, spot.type)
                    ? testChoice(frame.link, spot.type, spot.value, row.member)
                    : binary(frame.link.tree, operatorEqual, tag, number);
            result = frame.link.tree.expressions.add(new Choice(test, pointer, result));
        }
    }
    if (result === null) {
        throw new Error("A union without members");
    }
    return new Spot(behind(frame.link.tree, result, held), step.type, ownedPassing);
}

// The loan of what is in a place.
export function lentSpot(link: mut<Link>, spot: Spot, access: PassingMode): ExpressionId {
    if (link.gpu.registerRead(spot.type, access)) {
        return method0(link.tree, spot.value, "copy");
    }
    const form = loanForm(link.program, spot.type, access.mutable());
    if (!spot.content.owned() && !spot.content.mutable()) {
        return spot.value;
    }
    if (form.same(loanView)) {
        return access.mutable() ? spot.value : runtimeCall(link, runtimeReadview, spot.value);
    }
    return lent(link, spot.type, form, spot.value);
}

function lent(link: mut<Link>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    if (form.same(loanMaybe)) {
        const arm = onlyArm(link.program, type);
        if (arm === null || !loanForm(link.program, arm, false).same(loanPointer)) {
            throw new Error("Expected an arm whose loan is a pointer");
        }
        const boxed = link.layout.boxes.has(arm);
        return runtimeCall(link, boxed ? runtimeLendmaybebox : runtimeLendmaybe, value);
    }
    if (form.same(loanUnion) || form.same(loanWide)) {
        return method0(link.tree, value, "lent");
    }
    return value;
}
