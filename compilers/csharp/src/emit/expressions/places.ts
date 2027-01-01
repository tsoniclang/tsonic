import { ConstructorBody, Host } from "@program/targets/control/bodies";
import type { Storage } from "@program/targets/control/bodies";
import {
    type Frame,
    callOnly,
    discard,
    factoryHome,
    loaded,
    ordinaryLoan,
    stableHome,
    retainLocal,
} from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import {
    type Location,
    type Use,
    SelectOnly,
    Lend,
    CopyValue,
    MoveValue,
    FieldPath,
    ArmPath,
    type Suspension,
} from "@program/targets/control/events";
import { BindingRef } from "@core/bodies/structure";
import { rowCount, rowAt } from "@platform/list";
import { projection, armOf, partLoan } from "../values/place.js";
import type { TypeId } from "@types/rows/type-rows";
import { tagged, absence } from "../../layout/union.js";
import { armType } from "../../layout/shape.js";
import {
    type Operand,
    Child,
    Conditional as NativeConditional,
    Aggregate,
    FieldAccess,
    Syntax,
    runtimeCall,
    readUnion,
    type Expression,
    Invoke,
    Reference,
} from "../../tree/expression.js";
import {
    type ExpressionKind,
    Call,
    Coalesce,
    Read,
    Projection,
    Field,
    type SharedField,
    ArmValue,
    type Element,
    type ThroughLoan,
    Conditional,
    Construct,
    Fill,
    Literal,
    FunctionValue,
} from "@core/bodies/expressions";
import type { Invocation, Target } from "@program/targets/control/bodies";
import { CallSignature } from "@core/storage/signature";
import { MachineTarget, projection as lentPart } from "@core/operations/machine";
import { Variable } from "../../tree/routine.js";
import { unionRead, deliverValue, tagSource } from "../values/union.js";
import { Declare, type Statement } from "../../tree/statement.js";
import { carried, retainedLoan } from "../../layout/loan.js";

export function selectPlace(frame: mut<Frame>, source: Source, place: Location, root: uint32): uint32 {
    let value = root;
    const origin = place.root;
    let owner = is<BindingRef>(origin) ? source.body.binding(origin).type : source.program.constant(origin).type;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        if (is<FieldPath>(part) && i + 1 !== rowCount(place.path)) {
            frame.requests.required.requireField(owner.position, part.index);
        }
        value = projection(frame, source, part, value, owner);
        owner = part.type;
    }
    return value;
}

// A CLR property has no location. A field that is lent, or whose own parts change, stays a CLR field.
export function requireLocation(frame: mut<Frame>, source: Source, use: Use): void {
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    if (!is<Projection<Use>>(node)) {
        return;
    }
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = node.part;
    if (is<Field>(part)) {
        const owner = source.body.expression(node.base.expression).type;
        frame.requests.required.requireField(owner.position, part.position);
    }
}

function fieldPlace(frame: Frame, index: uint32): boolean {
    let cursor = index;
    while (true) {
        const part: borrow<Expression> = frame.routine.expressions[cursor];
        if (is<FieldAccess>(part)) {
            cursor = part.receiver;
        } else if (is<Syntax>(part) && part.projection && part.children.len() === 1 && part.typeArgument.isEmpty()) {
            cursor = part.children[0];
        } else {
            return (
                is<Reference>(part) && !part.lend && !part.descriptor && part.arm === null && part.materialize === null
            );
        }
    }
}

function confinedInput(source: Source, use: Use, field: boolean, converted: boolean): boolean {
    const saved = use.save;
    if (
        saved === null ||
        (use.convert !== null) !== converted ||
        use.separated !== null ||
        use.activation !== null ||
        use.wholeBacking !== null ||
        rowCount(use.support) !== 0 ||
        rowCount(use.selectors) !== 0 ||
        (converted ? !is<MoveValue>(use.access) : !is<Lend | CopyValue>(use.access))
    ) {
        return false;
    }
    const expression = source.body.expression(use.expression);
    const binding = source.body.binding(saved);
    const storage: borrow<Storage> = binding.storage;
    if (
        binding.name !== null ||
        binding.declaration !== null ||
        (binding.mutable && !field) ||
        (!converted && binding.type.position !== expression.type.position) ||
        (storage.addressRequired && !field) ||
        storage.conditional ||
        storage.captured ||
        storage.partial ||
        storage.suspended ||
        storage.escapes ||
        storage.requiresBacking ||
        storage.sharedCell ||
        retainedLoan(source.layout.shapes.table.definitions.groups, storage) ||
        rowCount(storage.support) !== 0 ||
        (!field && source.layout.shapes.selected.facts.hasDuty(binding.type))
    ) {
        return false;
    }
    return true;
}

// A later extracted statement would have to run after this constructor.
// Work backwards only over a suffix that is still adjacent to its call.
export function presentArguments(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: mut<uint32[]>,
): void {
    const count = rowCount(call.inputs);
    if (values.len() < count || !is<CallSignature>(call.target.signature) || call.bounds !== null) {
        return;
    }
    const block = frame.routine.current;
    let i = count;
    while (i !== 0) {
        i -= 1;
        const use = rowAt(call.inputs, i);
        const saved = use.save;
        if (saved === null) {
            continue;
        }
        const remaining = frame.routine.blocks[block].nodes.len();
        if (remaining === 0 || !use.mode.owned() || !confinedInput(source, use, false, true)) {
            break;
        }
        const index = values.len() - count + i;
        const slot = frame.homes.local(saved);
        const supplied: borrow<Expression> = frame.routine.expressions[values[index]];
        if (!is<Reference>(supplied) || !supplied.plainLocal() || supplied.slot !== slot) {
            break;
        }
        const last = frame.routine.blocks[block].nodes[remaining - 1];
        const row: borrow<Statement> = frame.routine.statements[last];
        if (
            !is<Declare>(row) ||
            !row.savedOperand ||
            row.variable !== slot ||
            row.initial === null ||
            row.materialized ||
            row.usingValue ||
            row.lendInitial ||
            frame.routine.statementNotes.containsKey(last)
        ) {
            break;
        }
        const initial: uint32 = row.initial;
        const payload: borrow<Expression> = frame.routine.expressions[initial];
        if (
            !is<Aggregate>(payload) ||
            payload.armIndex === null ||
            payload.armIndex === 0 ||
            payload.type.keyword !== frame.routine.variables[slot].type.keyword
        ) {
            break;
        }
        const item: borrow<Operand> = payload.items[0];
        if (!is<Child>(item)) {
            break;
        }
        const produced: borrow<Expression> = frame.routine.expressions[item.index];
        if (is<Invoke>(produced)) {
            if (
                produced.native ||
                !produced.direct ||
                produced.callee !== null ||
                !is<ConstructorBody>(source.layout.shapes.selected.body(produced.method, new Host()).form)
            ) {
                break;
            }
        } else if (!is<Aggregate>(produced)) {
            break;
        }
        frame.routine.blocks[block].nodes.pop();
        values[index] = initial;
    }
}

export function directInput(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 | null {
    const saved = use.save;
    const expression = source.body.expression(use.expression);
    const field = is<Projection<Use>>(expression.kind) && is<Field>(expression.kind.part) && is<Lend>(use.access);
    if (saved === null || !confinedInput(source, use, field, false)) {
        return null;
    }
    if (!field && (!is<Read>(expression.kind) || (!use.mode.read() && is<BindingRef>(expression.kind.root)))) {
        return null;
    }
    const result: borrow<Expression> = frame.routine.expressions[value];
    if (
        !is<Reference>(result) ||
        result.constant ||
        result.slot !== frame.homes.local(saved) ||
        result.fields.len() !== 0 ||
        result.arm !== null ||
        result.lend ||
        result.descriptor
    ) {
        return null;
    }
    const slot = result.slot;
    const local = frame.routine.variables[slot];
    if (
        (local.type.storage() && !field) ||
        local.type.union ||
        local.type.view ||
        local.type.address ||
        local.type.interior ||
        local.captured ||
        local.conditional ||
        !local.backing.isEmpty() ||
        (field ? local.mode.isEmpty() : local.mode === "ref ")
    ) {
        return null;
    }
    const block = frame.routine.current;
    const count = frame.routine.blocks[block].nodes.len();
    if (count === 0) {
        return null;
    }
    const last = frame.routine.blocks[block].nodes[count - 1];
    const declaration: borrow<Statement> = frame.routine.statements[last];
    if (
        !is<Declare>(declaration) ||
        declaration.variable !== slot ||
        declaration.initial === null ||
        declaration.usingValue ||
        frame.routine.statementNotes.containsKey(last)
    ) {
        return null;
    }
    const initial: uint32 = declaration.initial;
    if (field) {
        if (
            declaration.materialized ||
            frame.routine.expressionTypes[initial].keyword !== local.type.keyword ||
            !fieldPlace(frame, initial)
        ) {
            return null;
        }
        frame.routine.blocks[block].nodes.pop();
        return initial;
    }
    if (!is<Read>(expression.kind)) {
        return null;
    }
    const original: borrow<Expression> = frame.routine.expressions[initial];
    if (
        !is<Reference>(original) ||
        original.fields.len() !== 0 ||
        original.arm !== null ||
        original.lend ||
        original.descriptor ||
        original.materialize !== null ||
        frame.routine.expressionTypes[initial].keyword !== local.type.keyword
    ) {
        return null;
    }
    const root = expression.kind.root;
    if (is<BindingRef>(root)) {
        const input = source.body.binding(root);
        if (
            original.constant ||
            original.slot !== frame.homes.local(root) ||
            input.mutable ||
            input.storage.captured ||
            input.storage.replacesInput ||
            input.storage.sharedCell ||
            (!local.type.scalar && !is<Lend>(use.access))
        ) {
            return null;
        }
    } else if (!original.constant) {
        return null;
    }
    frame.routine.blocks[block].nodes.pop();
    return initial;
}

export function inputPlace(frame: mut<Frame>, source: Source, use: Use, type: TypeId, value: uint32): uint32 {
    if (use.mode.read() && tagged(source.program, type)) {
        const original =
            use.save === null && tagged(source.program, source.body.expression(use.expression).type)
                ? tagSource(frame, value)
                : value;
        return unionRead(frame, source, use, original);
    }
    const immediate = directInput(frame, source, use, value);
    if (immediate !== null) {
        return immediate;
    }
    const native = frame.routine.expressionTypes[value];
    if (
        use.mode.read() &&
        (native.union || native.nullable() || native.keyword === "global::Tsonic.Runtime.UnionLoan")
    ) {
        const outer = frame.type;
        const arm = armOf(frame, source, value, type);
        frame.type = outer;
        return arm;
    }
    if (
        use.save === null &&
        !use.sourceUnchanged &&
        use.mode.read() &&
        is<CopyValue>(use.access) &&
        source.body.place(use) !== null &&
        !native.scalar &&
        !native.view &&
        !native.borrowed &&
        !(native.storage() && native.copyMethod())
    ) {
        return frame.hold(value, "", source.body.expression(use.expression).names);
    }
    return value;
}

export function observe(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    if (is<SelectOnly | Lend>(use.access)) {
        return value;
    }
    const item = loaded(frame, value);
    const type = frame.routine.expressionTypes[item];
    if (type.keyword === "global::Tsonic.Runtime.UnionLoan" && is<CopyValue>(use.access)) {
        const supplied = source.body.expression(use.expression).type;
        const owner = armType(source.layout.shapes, supplied);
        if (!owner.union) {
            return armOf(frame, source, item, supplied);
        }
        frame.type = owner;
        return frame.add(readUnion(owner.keyword, item));
    }
    if (use.sourceUnchanged && use.mode.read()) {
        return item;
    }
    if (type.storage() && is<CopyValue>(use.access) && type.copyMethod()) {
        return frame.add(new Syntax(["", type.operation("Copy")], [item]));
    }
    if (type.storage() && is<MoveValue>(use.access) && source.body.place(use) !== null) {
        let transfer = new Syntax(["", type.operation("Take")], [item]);
        transfer.transfer = true;
        return frame.add(move(transfer));
    }
    return item;
}

function selectedSave(source: Source, frame: Frame, use: Use, value: uint32): BindingRef | null {
    let saved = use.save;
    if (saved === null && is<Lend>(use.access)) {
        const place: borrow<Location | null> = source.body.place(use);
        const expression = source.body.expression(use.expression);
        const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
        if (
            place !== null &&
            is<BindingRef>(place.root) &&
            rowCount(place.path) === 0 &&
            is<Call<Use, Invocation>>(node)
        ) {
            const signature = node.target.signature;
            const owner = source.body.binding(place.root);
            const type = frame.routine.expressionTypes[value];
            if (
                is<CallSignature>(signature) &&
                signature.content.owned() &&
                owner.mode.owned() &&
                owner.type.position === expression.type.position &&
                ((type.storage() && !type.plainCollection()) || source.layout.shapes.selected.facts.hasDuty(owner.type))
            ) {
                saved = place.root;
            }
        }
    }
    return saved;
}

export function absentInput(source: Source, use: Use, saved: BindingRef, declaration: boolean): boolean {
    const destination = source.body.binding(saved);
    const expression = source.body.expression(use.expression);
    return (
        absence(source.program, expression.type) &&
        is<Literal>(expression.kind) &&
        destination.name === null &&
        destination.declaration === null &&
        (declaration ? absence(source.program, destination.type) : !destination.mutable) &&
        !destination.storage.captured &&
        !destination.storage.conditional &&
        !destination.storage.addressRequired &&
        !destination.storage.requiresBacking &&
        !destination.storage.escapes &&
        !destination.storage.sharedCell &&
        !destination.storage.suspended &&
        !retainedLoan(source.layout.shapes.table.definitions.groups, destination.storage) &&
        rowCount(destination.storage.support) === 0 &&
        rowCount(use.support) === 0 &&
        use.wholeBacking === null &&
        use.activation === null &&
        use.separated === null &&
        (absence(source.program, destination.type) || (use.mode.read() && tagged(source.program, destination.type)))
    );
}

export function save(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    const saved = selectedSave(source, frame, use, value);
    if (saved === null) {
        return value;
    }
    const index = frame.homes.local(saved);
    const actual: borrow<Expression> = frame.routine.expressions[value];
    if (is<Reference>(actual) && !actual.constant && actual.slot === index) {
        return value;
    }
    if (is<Reference>(actual) && !actual.constant) {
        const origin: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
        if (
            is<Read>(origin) &&
            is<BindingRef>(origin.root) &&
            frame.homes.functions.containsKey(origin.root.position)
        ) {
            return value;
        }
    }
    const destination = source.body.binding(saved);
    if (absentInput(source, use, saved, false)) {
        return value;
    }
    const stackOnly = frame.routine.variables[index].type.stackOnly;
    const transientRange = stackOnly && is<Invoke>(actual) && actual.native;
    if (stackOnly) {
        callOnly(frame, value);
    }
    let initial = ordinaryLoan(frame, value);
    const input = frame.routine.expressionTypes[initial];
    const keepSlice =
        !transientRange &&
        input.view &&
        frame.routine.variables[index].type.view &&
        (!input.stackOnly || !retainedLoan(source.layout.shapes.table.definitions.groups, destination.storage));
    const keepUnion = input.keyword === "global::Tsonic.Runtime.UnionLoan" && frame.routine.variables[index].type.union;
    if (
        (input.address || keepSlice || keepUnion) &&
        !destination.mode.owned() &&
        frame.routine.variables[index].type.keyword !== "global::Tsonic.Runtime.UnionLoan"
    ) {
        const existing = frame.routine.variables[index];
        let descriptor = new Variable(input, "", existing.scope);
        descriptor.name = existing.name;
        descriptor.captured = existing.captured;
        descriptor.localStorage = false;
        frame.routine.variables[index] = descriptor;
    }
    const target = frame.routine.variables[index].type;
    if (target.keyword === "global::Tsonic.Runtime.UnionLoan") {
        initial = unionRead(frame, source, use, value);
    } else if (target.nullable() || (target.union && destination.mode.owned())) {
        const original = source.body.expression(use.expression).type;
        initial = deliverValue(frame, source, original, destination.type, value);
    }
    const delivered: borrow<Expression> = frame.routine.expressions[initial];
    if (
        (target.union || target.nullable()) &&
        use.mode.read() &&
        is<Aggregate>(delivered) &&
        delivered.armIndex !== null &&
        delivered.armIndex === 0 &&
        !destination.mutable &&
        !destination.storage.addressRequired &&
        !destination.storage.requiresBacking &&
        !retainedLoan(source.layout.shapes.table.definitions.groups, destination.storage) &&
        !destination.storage.escapes &&
        !target.storage() &&
        !source.layout.shapes.selected.facts.hasDuty(destination.type)
    ) {
        return initial;
    }
    let declaration = new Declare(index, initial, false);
    declaration.savedOperand = use.save !== null;
    const address = addressable(frame, source, use, initial);
    declaration.materialized = !address && frame.routine.variables[index].mode === "in ";
    if (
        address &&
        retainedLoan(source.layout.shapes.table.definitions.groups, destination.storage) &&
        !frame.routine.variables[index].mode.isEmpty()
    ) {
        frame.type = target;
        frame.type.address = true;
        let home = "";
        const whole: borrow<Location | null> = use.wholeBacking;
        const place: borrow<Location | null> = whole !== null ? whole : source.body.place(use);
        if (
            whole !== null &&
            is<Call<Use, Invocation>>(source.body.expression(use.expression).kind) &&
            (!is<BindingRef>(whole.root) || whole.root.position !== saved.position)
        ) {
            discard(frame, initial);
            initial = location(frame, source, whole);
        }
        if (place !== null && is<BindingRef>(place.root)) {
            const root = frame.homes.local(place.root);
            stableHome(frame, root);
        }
        const operand: borrow<Expression> = frame.routine.expressions[initial];
        if (is<Reference>(operand) && !operand.constant) {
            const slot: uint32 = operand.slot;
            stableHome(frame, slot);
            home = frame.routine.variables[slot].backing;
        }
        const lent = home.isEmpty() && place !== null ? builtHome(frame, place, initial) : null;
        const descriptor =
            lent !== null
                ? lent
                : !home.isEmpty()
                  ? frame.add(new Syntax([home], []))
                  : (partLoan(frame, initial) ?? frame.add(runtimeCall("Loan", [".Of(() => ref ", ")"], [initial])));
        retainLocal(frame, index, descriptor);
    } else {
        frame.emit(move(declaration));
    }
    frame.type = frame.routine.variables[index].type;
    return frame.add(new Reference(index));
}

// C# has no lambda over a member of a struct, or over an input that is a reference. A loan that is stored
// there leaves its holder first, and the lambda takes the copy: `var value = this.guard;`.
export function outsideHolder(frame: mut<Frame>, source: Source, place: Location, value: uint32): uint32 {
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return value;
    }
    const index = frame.homes.local(root);
    const holder = frame.routine.variables[index];
    const member = frame.routine.receiver !== null && frame.routine.receiver === index && holder.type.storage();
    if (holder.type.address || (holder.mode.isEmpty() && !member)) {
        return value;
    }
    const outer = frame.type;
    frame.type = holder.type;
    let result = frame.add(new Reference(index));
    let owner = source.body.binding(root).type;
    let left = false;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        result = projection(frame, source, part, result, owner);
        owner = part.type;
        if (!left && frame.routine.expressionTypes[result].address) {
            result = frame.hold(result, "", source.body.binding(root).names);
            left = true;
        }
    }
    frame.type = outer;
    return left ? result : value;
}

// A constructor that lends the value it builds becomes a factory, because no lambda can name `this` of a struct.
// The value then has a home of its own. The answer is the loan of the whole value, or null for a part of it.
function builtHome(frame: mut<Frame>, place: Location, value: uint32): uint32 | null {
    const root = place.root;
    if (!is<BindingRef>(root) || !frame.routine.constructs) {
        return null;
    }
    const slot = frame.homes.local(root);
    if (frame.routine.receiver === null || frame.routine.receiver !== slot) {
        return null;
    }
    // A constructor that is a factory already has an ordinary local.
    if (frame.routine.explicitReceiver && frame.routine.variables[slot].backing.isEmpty()) {
        return null;
    }
    factoryHome(frame, slot);
    const backing = frame.routine.variables[slot].backing;
    const item: borrow<Expression> = frame.routine.expressions[value];
    if (backing.isEmpty() || !is<Reference>(item) || item.constant || item.slot !== slot) {
        return null;
    }
    return frame.add(new Syntax([backing], []));
}

// A lambda cannot name an input that is a reference, or the receiver of a struct.
function unnamedHolder(frame: Frame, place: Location): boolean {
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return true;
    }
    const index = frame.homes.local(root);
    const holder = frame.routine.variables[index];
    const member = frame.routine.receiver !== null && frame.routine.receiver === index && holder.type.storage();
    return (
        !holder.type.address && !holder.localStorage && holder.backing.isEmpty() && (holder.mode === "in " || member)
    );
}

export function location(frame: mut<Frame>, source: Source, place: Location): uint32 {
    const root = place.root;
    if (is<BindingRef>(root)) {
        const index = frame.homes.local(root);
        const previous = frame.type;
        frame.type = frame.routine.variables[index].type;
        const value = frame.add(new Reference(index));
        const result = selectPlace(frame, source, place, value);
        frame.type = previous;
        return result;
    }
    let name = new Reference(source.program.constant(root).value.position);
    name.constant = true;
    const index = frame.add(move(name));
    return selectPlace(frame, source, place, index);
}

export function sameLayout(frame: Frame, first: uint32, second: uint32): boolean {
    const left = frame.routine.expressionTypes[first];
    const right = frame.routine.expressionTypes[second];
    return (
        !left.address && !right.address && left.keyword === frame.type.keyword && right.keyword === frame.type.keyword
    );
}

export function convertedPlace(source: Source, use: Use): boolean {
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    if (is<Projection<Use>>(node) && is<ArmValue>(node.part)) {
        const product = source.layout.shapes.table.products.get(node.part.type.position);
        if (product !== null && product.storedIn.contains(source.body.expression(node.base.expression).type.position)) {
            return true;
        }
    }
    const place: borrow<Location | null> = source.body.place(use);
    if (place === null || rowCount(place.path) === 0) {
        return false;
    }
    const origin = place.root;
    let owner = is<BindingRef>(origin) ? source.body.binding(origin).type : source.program.constant(origin).type;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        if (is<FieldPath | ArmPath>(part)) {
            const product = source.layout.shapes.table.products.get(part.type.position);
            if (product !== null && product.storedIn.contains(owner.position)) {
                return true;
            }
        }
        owner = part.type;
    }
    return false;
}

export function addressable(frame: Frame, source: Source, use: Use, value: uint32): boolean {
    if (!is<Lend | SelectOnly>(use.access) || convertedPlace(source, use)) {
        return false;
    }
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    if (is<Call<Use, Invocation>>(node)) {
        const signature = node.target.signature;
        return (
            is<CallSignature>(signature) &&
            !signature.content.owned() &&
            !carried(source.program, signature.result, signature.content.read())
        );
    }
    const emitted: borrow<Expression> = frame.routine.expressions[value];
    if (is<NativeConditional>(emitted)) {
        return emitted.byRef;
    }
    return is<Read | Projection<Use> | Conditional<Use>>(node);
}

// Selecting a payload of a temporary union by ref does not give the
// getter a place that survives the selection.
function snapshotChoice(
    source: Source,
    kind: ExpressionKind<Use, Invocation, Suspension>,
    row: Expression,
    use: Use,
): boolean {
    return (
        is<Coalesce<Use>>(kind) &&
        (!(is<NativeConditional>(row) && row.byRef) ||
            (use.mode.read() &&
                kind.left.wholeBacking === null &&
                (source.body.place(kind.left) === null ||
                    is<Conditional<Use>>(source.body.expression(kind.left.expression).kind))))
    );
}

function stabilizeRoot(frame: mut<Frame>, source: Source, use: Use): void {
    const whole: borrow<Location | null> = use.wholeBacking;
    const place: borrow<Location | null> = source.body.place(use);
    if (whole !== null && is<BindingRef>(whole.root)) {
        const home = frame.homes.local(whole.root);
        stableHome(frame, home);
        return;
    }
    if (rowCount(use.support) === 1 && rowAt(use.support, 0).reborrow) {
        const root = rowAt(use.support, 0).backing.root;
        if (is<BindingRef>(root)) {
            const home = frame.homes.local(root);
            stableHome(frame, home);
        }
        return;
    }
    if (place !== null && is<BindingRef>(place.root)) {
        const home = frame.homes.local(place.root);
        stableHome(frame, home);
    }
}

function independentInput(frame: Frame, row: Expression, use: Use, scalar: boolean): boolean {
    if (is<Reference>(row) && !row.constant && scalar && use.mode.read()) {
        const input = frame.routine.variables[row.slot];
        return !input.localStorage && input.mode.isEmpty() && input.backing.isEmpty();
    }
    return false;
}

function constantLoan(frame: mut<Frame>, slot: uint32): uint32 {
    let lent = new Reference(slot);
    lent.constant = true;
    lent.lend = true;
    return frame.add(move(lent));
}

export function storedLocation(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    const native = frame.routine.expressionTypes[value];
    if (native.address) {
        return ordinaryLoan(frame, value);
    }
    requireLocation(frame, source, use);
    const outer = frame.type;
    frame.type = native;
    frame.type.address = true;
    frame.requests.runtime.addresses = true;
    const row: borrow<Expression> = frame.routine.expressions[value];
    const named = is<Reference>(row);
    const whole: borrow<Location | null> = use.wholeBacking;
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    let temporary = is<Construct<Use> | Fill | Literal | FunctionValue<Use>>(kind);
    // The access to a cell or a block gives a reference. The value behind it stays where it is.
    let referred = false;
    if (is<Call<Use, Invocation>>(kind)) {
        const target: borrow<Target> = kind.target.target;
        referred = is<MachineTarget>(target) && lentPart(target) !== null;
        const signature = kind.target.signature;
        temporary = source.body.place(use) === null && is<CallSignature>(signature) && signature.content.owned();
    }
    // A local that holds its value through a location already has the answer.
    const saved = use.save;
    if (
        is<Reference>(row) &&
        !row.constant &&
        !is<CopyValue>(use.access) &&
        (whole === null || (saved !== null && row.slot === frame.homes.local(saved) && row.fields.len() === 0))
    ) {
        const held = frame.routine.variables[row.slot].backing;
        if (!held.isEmpty()) {
            const existing = frame.add(new Syntax([held], []));
            frame.type = outer;
            return existing;
        }
    }
    const independent = independentInput(frame, row, use, native.scalar);
    const choice = !named && snapshotChoice(source, kind, row, use);
    if (is<Reference>(row) && row.constant && row.fields.len() === 0 && use.mode.read()) {
        const address = constantLoan(frame, row.slot);
        frame.type = outer;
        return address;
    }
    // A consumed value lent for this call is the backing. Its whole
    // place can name a transfer slot with no separate declaration.
    const consumed = is<MoveValue>(use.access) && use.mode.read() && use.save === null;
    if (independent || consumed || is<CopyValue>(use.access) || (whole === null && !named && (temporary || choice))) {
        const initial = frame.add(runtimeCall("Loan", [".Snapshot(", ")"], [value]));
        frame.type = outer;
        return initial;
    }
    let selected = value;
    if (
        is<Call<Use, Invocation>>(kind) &&
        !named &&
        (whole !== null || (rowCount(use.support) === 1 && rowAt(use.support, 0).reborrow))
    ) {
        discard(frame, value);
    }
    if (whole !== null) {
        selected = location(frame, source, whole);
    } else if (rowCount(use.support) === 1 && rowAt(use.support, 0).reborrow) {
        selected = location(frame, source, rowAt(use.support, 0).backing);
    } else if (source.body.place(use) === null && !named && !referred) {
        frame.type = native;
        selected = frame.hold(value, "", source.body.expression(use.expression).names);
    }
    const place: borrow<Location | null> = source.body.place(use);
    stabilizeRoot(frame, source, use);
    frame.type = native;
    frame.type.address = true;
    if (frame.routine.expressionTypes[selected].address) {
        const address = ordinaryLoan(frame, selected);
        frame.type = outer;
        return address;
    }
    const item: borrow<Expression> = frame.routine.expressions[selected];
    if (is<Reference>(item) && !item.constant) {
        const slot: uint32 = item.slot;
        stableHome(frame, slot);
        const backing = frame.routine.variables[slot].backing;
        if (!backing.isEmpty()) {
            const loan = frame.add(new Syntax([backing], []));
            frame.type = outer;
            return loan;
        }
    }
    const part = partLoan(frame, selected);
    if (part !== null) {
        frame.type = outer;
        return part;
    }
    const base: borrow<Location | null> = whole !== null ? whole : place;
    let fixed = false;
    if (base !== null) {
        const outside = outsideHolder(frame, source, base, selected);
        fixed = outside === selected && use.mode.read() && unnamedHolder(frame, base);
        if (outside === selected && !fixed) {
            const built = builtHome(frame, base, selected);
            if (built !== null) {
                frame.type = outer;
                return built;
            }
        }
        selected = outside;
    }
    // Nothing can write behind this read loan while it lives, so a copy of the value is the same loan.
    const form = fixed ? "Snapshot(" : "Of(() => ref ";
    const result = frame.add(runtimeCall("Loan", ["." + form, ")"], [selected]));
    frame.type = outer;
    return result;
}

export function readPlace(frame: mut<Frame>, source: Source, node: Read): uint32 {
    const root = node.root;
    if (is<BindingRef>(root)) {
        const index = frame.homes.local(root);
        frame.type = frame.routine.variables[index].type;
        return frame.homes.singletons.get(index) ?? frame.add(new Reference(index));
    }
    let value = new Reference(source.program.constant(root).value.position);
    value.constant = true;
    return frame.add(move(value));
}
