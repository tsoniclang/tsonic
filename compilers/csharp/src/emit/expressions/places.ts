import {
    ArmValue,
    Call,
    Coalesce,
    Conditional,
    Construct,
    type Element,
    Field,
    Fill,
    FunctionValue,
    Literal,
    Projection,
    Read,
    type SharedField,
    type ThroughLoan,
} from "@core/bodies/expressions";
import { BindingRef, type ExpressionRef } from "@core/bodies/structure";
import { MachineTarget, projection as lentPart } from "@core/operations/machine";
import { CallSignature } from "@core/storage/signature";
import { rowAt, rowCount } from "@platform/list";
import type { Binding, Invocation, PublishedExpression, Target } from "@program/targets/control/bodies";
import {
    CopyValue,
    FieldPath,
    Lend,
    type Location,
    MoveValue,
    SelectOnly,
    SymbolicLiteral,
    type Use,
} from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { Type } from "../../tree/type.js";
import { carried, retainedLoan, unionLoan } from "../../layout/loan.js";
import { absence, tagged } from "../../layout/union.js";
import {
    Conditional as NativeConditional,
    DefaultValue,
    type Expression,
    FieldAccess,
    Invoke,
    Literal as LiteralValue,
    readUnion,
    Reference,
    runtimeCall,
    Syntax,
} from "../../tree/expression.js";
import { Variable } from "../../tree/routine.js";
import { Declare, If, Return } from "../../tree/statement.js";
import { retained } from "../frame/bindings.js";
import {
    callOnly,
    chosen,
    discard,
    factoryHome,
    formalInput,
    type Frame,
    joinReads,
    loaded,
    ordinaryLoan,
    retainLocal,
    settle,
    stableHome,
} from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { givenMode, givesOwned } from "../types/signature.js";
import { expressionType, hasEnd, localType } from "../types/declared.js";
import { adapt, Conversion, optionalForm } from "../values/optional.js";
import { armOf, partLoan, projection } from "../values/place.js";
import { spanOf } from "../values/array.js";
import { copied, taken } from "../values/transfer.js";
import { deliverValue, tagSource, unionRead } from "../values/union.js";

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
    const node: borrow<PublishedExpression> = source.body.expression(use.expression).kind;
    if (!is<Projection<Use>>(node)) {
        return;
    }
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = node.part;
    if (is<Field>(part)) {
        const owner = source.body.expression(node.base.expression).type;
        frame.requests.required.requireField(owner.position, part.position);
    }
}

export function lentUnion(frame: mut<Frame>, source: Source, use: Use, value: uint32, wanted: Type): uint32 {
    const plain = use.save !== null || !tagged(source.program, source.body.expression(use.expression).type);
    return unionRead(frame, source, use, plain ? value : tagSource(frame, value), wanted);
}

// A value in the view that an input declares: a loan of a union, or a span.
export function viewPlace(frame: mut<Frame>, source: Source, use: Use, value: uint32, wanted: Type): uint32 {
    if (wanted.byType) {
        return lentUnion(frame, source, use, value, wanted);
    }
    if (wanted.stackOnly) {
        callOnly(frame, value);
    }
    return spanOf(frame, value, wanted);
}

export function inputPlace(frame: mut<Frame>, source: Source, use: Use, type: TypeId, value: uint32): uint32 {
    if (use.mode.read() && tagged(source.program, type)) {
        const wanted = unionLoan(localType(source.layout.shapes, frame.scopes, type));
        return lentUnion(frame, source, use, value, wanted);
    }
    const native = frame.routine.expressionTypes[value];
    if (use.mode.read() && (native.union || optionalForm(native) || native.unionLoan)) {
        const outer = frame.type;
        const arm = armOf(frame, source, value, type, source.body.expression(use.expression).type);
        frame.type = outer;
        return arm;
    }
    if (
        use.save === null &&
        !use.sourceUnchanged &&
        use.mode.read() &&
        is<CopyValue>(use.access) &&
        source.body.place(use) !== null &&
        native.storage() &&
        !native.copyMethod() &&
        !native.view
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
    if (type.unionLoan && is<CopyValue>(use.access)) {
        const supplied = source.body.expression(use.expression).type;
        const owner = expressionType(source.layout.shapes, frame.scopes, source.body, use.expression);
        if (!owner.union) {
            return armOf(frame, source, item, supplied, supplied);
        }
        frame.type = owner;
        return frame.add(readUnion(owner.keyword, item));
    }
    if (use.sourceUnchanged && use.mode.read()) {
        return item;
    }
    if (type.lentOptional && is<CopyValue>(use.access)) {
        const wanted = expressionType(source.layout.shapes, frame.scopes, source.body, use.expression);
        return adapt(frame, item, wanted);
    }
    if (type.storage() && is<CopyValue>(use.access) && type.copyMethod()) {
        return copied(frame, type, item);
    }
    if (type.storage() && is<MoveValue>(use.access) && source.body.place(use) !== null) {
        return hasEnd(source.layout.shapes, source.body.expression(use.expression).type)
            ? taken(frame, type, item)
            : item;
    }
    return item;
}

// The local of a result that nobody takes and that only C# has to end: exchange(rows, at, x); with an old element of type T.
// Shared selects no home for it, because its end does nothing that the program can observe.
export function droppedHome(frame: Frame, use: Use): BindingRef | null {
    const dropped = use.dropped;
    if (dropped === null) {
        return null;
    }
    const releases = retained(frame.homes);
    for (let i: uint32 = 0; i < rowCount(releases); i += 1) {
        if (rowAt(releases, i).position === dropped.position) {
            return dropped;
        }
    }
    return null;
}

function selectedSave(source: Source, frame: Frame, use: Use, value: uint32): BindingRef | null {
    let saved = use.save ?? droppedHome(frame, use);
    if (saved === null && is<Lend>(use.access)) {
        const place: borrow<Location | null> = source.body.place(use);
        const expression = source.body.expression(use.expression);
        const node: borrow<PublishedExpression> = expression.kind;
        if (
            place !== null &&
            is<BindingRef>(place.root) &&
            rowCount(place.path) === 0 &&
            is<Call<Use, Invocation>>(node)
        ) {
            const owner = source.body.binding(place.root);
            const type = frame.routine.expressionTypes[value];
            if (
                givesOwned(source.program, node.target) &&
                owner.mode.owned() &&
                owner.type.position === expression.type.position &&
                ((type.storage() && !type.plainCollection()) ||
                    source.layout.shapes.table.routines.definition(source.body.number).end(place.root).needed)
            ) {
                saved = place.root;
            }
        }
    }
    return saved;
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
        const origin: borrow<PublishedExpression> = source.body.expression(use.expression).kind;
        if (
            is<Read>(origin) &&
            is<BindingRef>(origin.root) &&
            frame.homes.functions.containsKey(origin.root.position)
        ) {
            return value;
        }
    }
    const destination = source.body.binding(saved);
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
        (!input.stackOnly ||
            !retainedLoan(source.layout.shapes.table.routines.definition(source.body.number), destination.storage));
    const keepUnion = input.unionLoan && frame.routine.variables[index].type.union;
    if (
        (input.address || keepSlice || keepUnion) &&
        !destination.mode.owned() &&
        !frame.routine.variables[index].type.unionLoan
    ) {
        const existing = frame.routine.variables[index];
        let descriptor = new Variable(input, "", existing.scope);
        descriptor.name = existing.name;
        descriptor.captured = existing.captured;
        descriptor.localStorage = false;
        frame.routine.variables[index] = descriptor;
    }
    writtenForm(frame, destination, index, value);
    const target = frame.routine.variables[index].type;
    if (target.unionLoan) {
        initial = unionRead(frame, source, use, value, target);
    } else if (optionalForm(target) || (target.union && destination.mode.owned())) {
        const original = source.body.expression(use.expression).type;
        initial = deliverValue(frame, source, new Conversion(original, destination.type), value, target);
    }
    if (settle(frame, index, initial)) {
        return frame.add(new Reference(index));
    }
    let declaration = new Declare(index, initial, false);
    const address = addressable(frame, source, use, initial);
    declaration.materialized = !address && frame.routine.variables[index].mode === "in ";
    if (
        address &&
        retainedLoan(source.layout.shapes.table.routines.definition(source.body.number), destination.storage) &&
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
                  : (partLoan(frame, initial) ?? readerLoan(frame, initial));
        retainLocal(frame, index, descriptor);
    } else {
        frame.emit(move(declaration));
    }
    frame.type = frame.routine.variables[index].type;
    return frame.add(new Reference(index));
}

// A place to write keeps the form in which its owner holds the value: ref Maybe<object> from a Mutex<Endpoint | null>.
function writtenForm(frame: mut<Frame>, destination: Binding, index: uint32, value: uint32): void {
    let supplied = frame.routine.expressionTypes[value];
    const wanted = frame.routine.variables[index].type;
    if (
        destination.mode.mutable() &&
        optionalForm(supplied) &&
        optionalForm(wanted) &&
        supplied.optional !== wanted.optional
    ) {
        supplied.refReturn = "";
        frame.routine.variables[index].type = supplied;
    }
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

// A lambda cannot name an input that is a reference, or the receiver of a struct. It cannot give the place of an input
// that is a value either.
function unnamedHolder(frame: Frame, place: Location): boolean {
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return true;
    }
    const index = frame.homes.local(root);
    const holder = frame.routine.variables[index];
    const member = frame.routine.receiver !== null && frame.routine.receiver === index && holder.type.storage();
    return (
        !holder.type.address &&
        !holder.localStorage &&
        holder.backing.isEmpty() &&
        (holder.mode === "in " || member || (holder.mode.isEmpty() && formalInput(frame, index)))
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

export function addressable(frame: Frame, source: Source, use: Use, value: uint32): boolean {
    if (!is<Lend | SelectOnly>(use.access)) {
        return false;
    }
    const node: borrow<PublishedExpression> = source.body.expression(use.expression).kind;
    if (is<Call<Use, Invocation>>(node)) {
        const mode = givenMode(source.program, node.target);
        if (mode === null || mode.owned()) {
            return false;
        }
        const native = frame.routine.expressionTypes[value];
        if (native.lentOptional || native.variable) {
            return true;
        }
        const signature = node.target.signature;
        const result = is<CallSignature>(signature) ? signature.result : source.body.expression(use.expression).type;
        return !carried(source.program, result, mode.read());
    }
    const emitted: borrow<Expression> = frame.routine.expressions[value];
    if (is<NativeConditional>(emitted)) {
        return emitted.byRef;
    }
    return is<Read | Projection<Use> | Conditional<Use>>(node);
}

// Selecting a payload of a temporary union by ref does not give the
// getter a place that survives the selection.
function snapshotChoice(source: Source, kind: PublishedExpression, row: Expression, use: Use): boolean {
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

// null where a loan is stored. The destination gives the type of the empty loan.
function noLoan(source: Source, use: Use): boolean {
    return absence(source.program, source.body.expression(use.expression).type);
}

// The loan of a place that no cell and no owner supplies.
function holderLoan(frame: mut<Frame>, source: Source, base: Location | null, place: uint32, read: boolean): uint32 {
    let selected = place;
    let fixed = false;
    if (base !== null) {
        const outside = outsideHolder(frame, source, base, selected);
        fixed = outside === selected && read && unnamedHolder(frame, base);
        if (outside === selected && !fixed) {
            const built = builtHome(frame, base, selected);
            if (built !== null) {
                return built;
            }
        }
        selected = outside;
    }
    // Nothing can write behind this read loan while it lives, so a copy of the value is the same loan.
    return fixed ? frame.add(runtimeCall("Loan", [".Snapshot(", ")"], [selected])) : readerLoan(frame, selected);
}

function captured(frame: Frame, slot: uint32): boolean {
    for (const capture of frame.routine.captures) {
        if (capture === slot) {
            return true;
        }
    }
    return false;
}

// A loan that reads its place through a function. C# lends the place of a field, and none of an input of a constructor, so
// a capture whose place is lent becomes a field.
function readerLoan(frame: mut<Frame>, place: uint32): uint32 {
    let at = place;
    while (true) {
        const row: borrow<Expression> = frame.routine.expressions[at];
        if (is<Reference>(row)) {
            const slot = row.slot;
            if (!row.constant && captured(frame, slot)) {
                frame.routine.lent.insert(slot);
            }
            break;
        }
        if (is<FieldAccess>(row)) {
            at = row.receiver;
        } else if (is<Syntax>(row) && row.projection && row.children.len() !== 0) {
            at = row.children[0];
        } else {
            break;
        }
    }
    return frame.add(runtimeCall("Loan", [".Of(() => ref ", ")"], [place]));
}

export function storedLocation(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    const native = frame.routine.expressionTypes[value];
    if (native.address) {
        return ordinaryLoan(frame, value);
    }
    if (noLoan(source, use)) {
        if (!is<LiteralValue | DefaultValue | Reference | FieldAccess>(frame.routine.expressions[value])) {
            discard(frame, value);
        }
        const around = frame.type;
        frame.type = native;
        frame.type.address = true;
        const empty = frame.add(new DefaultValue());
        frame.type = around;
        return empty;
    }
    requireLocation(frame, source, use);
    const outer = frame.type;
    frame.type = native;
    frame.type.address = true;
    frame.requests.runtime.addresses = true;
    const row: borrow<Expression> = frame.routine.expressions[value];
    const named = is<Reference>(row);
    const kind: borrow<PublishedExpression> = source.body.expression(use.expression).kind;
    // A call makes this value, and no local holds it, because nothing happens at its end. The loan holds it.
    const made = !named && ownedCall(source, use);
    const whole: borrow<Location | null> = made ? null : use.wholeBacking;
    let temporary = is<Construct<Use> | Fill | Literal | SymbolicLiteral | FunctionValue<Use>>(kind);
    // The access to a cell or a block gives a reference. The value behind it stays where it is.
    let referred = false;
    if (is<Call<Use, Invocation>>(kind)) {
        const target: borrow<Target> = kind.target.target;
        referred = is<MachineTarget>(target) && lentPart(target) !== null;
        temporary = made || (source.body.place(use) === null && givesOwned(source.program, kind.target));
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
    const result = holderLoan(frame, source, whole !== null ? whole : place, selected, use.mode.read());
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

// Whether the place comes from a property or a call that returns a reference.
export function projected(frame: Frame, value: uint32): boolean {
    let at = value;
    while (true) {
        const row: borrow<Expression> = frame.routine.expressions[at];
        if (is<Reference>(row) && !row.constant) {
            const local = frame.routine.variables[row.slot];
            return !local.backing.isEmpty() || local.type.address;
        }
        if (!is<FieldAccess>(row)) {
            return is<Syntax>(row) && row.projection;
        }
        at = row.receiver;
    }
}

// A call whose result belongs to the caller.
export function ownedCall(source: Source, use: Use): boolean {
    const node: borrow<PublishedExpression> = source.body.expression(use.expression).kind;
    return is<Call<Use, Invocation>>(node) && givesOwned(source.program, node.target);
}

// A place, or the call that returns a reference to one.
export function lentPlace(source: Source, use: Use): boolean {
    const call = is<Call<Use, Invocation>>(source.body.expression(use.expression).kind);
    return source.body.place(use) !== null || (call && is<Lend>(use.access) && !ownedCall(source, use));
}

// A written arm: its block and the value at the end of it.
export class Arm {
    readonly block: uint32;
    readonly value: uint32;

    constructor(block: uint32, value: uint32) {
        this.block = block;
        this.value = value;
    }
}

export class Arms {
    readonly condition: uint32;
    readonly yes: Arm;
    readonly no: Arm;
    // Whether the place is written, and whether it is a stored loan.
    readonly writable: boolean;
    readonly stored: boolean;

    constructor(condition: uint32, yes: owned<Arm>, no: owned<Arm>, writable: boolean, stored: boolean) {
        this.condition = condition;
        this.yes = move(yes);
        this.no = move(no);
        this.writable = writable;
        this.stored = stored;
    }
}

export function joinArms(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
    arms: Arms,
): uint32 {
    // Both sides of a list belong to one storage group, so the join has their form.
    if (arms.stored || !frame.routine.expressionTypes[arms.yes.value].listForm.isEmpty()) {
        frame.type = frame.routine.expressionTypes[arms.yes.value];
    }
    const returning = frame.returnPlace !== null && frame.returnPlace === id.position;
    const places =
        !arms.stored &&
        (arms.writable ||
            frame.type.lentOptional ||
            (addressable(frame, source, node.yes, arms.yes.value) &&
                addressable(frame, source, node.no, arms.no.value) &&
                (!frame.type.union || returning || sameLayout(frame, arms.yes.value, arms.no.value)) &&
                !frame.type.view));
    if (
        frame.routine.blocks[arms.yes.block].nodes.len() === 0 &&
        frame.routine.blocks[arms.no.block].nodes.len() === 0
    ) {
        let choice = new NativeConditional(arms.condition, arms.yes.value, arms.no.value);
        choice.byRef = places;
        return frame.add(move(choice));
    }
    if (places && returning) {
        // Each reference stays within the arm that evaluated its owner.
        frame.routine.enter(arms.yes.block);
        frame.emit(new Return(arms.yes.value, true));
        frame.routine.leave();
        frame.routine.enter(arms.no.block);
        frame.emit(new Return(arms.no.value, true));
        frame.routine.leave();
        frame.emit(new If(arms.condition, arms.yes.block, arms.no.block));
        frame.returnPlace = null;
        return frame.add(new DefaultValue());
    }
    if (places && !arms.writable && (frame.type.lentOptional || (node.yes.mode.read() && node.no.mode.read()))) {
        const local = joinReads(frame, arms.yes.block, arms.yes.value, arms.no.block, arms.no.value);
        frame.emit(new If(arms.condition, arms.yes.block, arms.no.block));
        return frame.add(new Syntax(["", ".At"], [local]));
    }
    const result = chosen(frame, arms.yes.block, arms.yes.value, arms.no.block, arms.no.value);
    frame.emit(new If(arms.condition, arms.yes.block, arms.no.block));
    return result;
}
