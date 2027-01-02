import type { Operations } from "../layout/contracts.js";
import { onlyArm } from "../layout/union.js";
import {
    boundArgument,
    argumentOrigins,
    hasChangeSlots,
    returnedField,
    independentReturn,
    storedOrigin,
    inputOrigins,
    objectOrigins,
} from "./frame/origins.js";
import { loanForm, loanMaybe, loanView } from "../layout/loan.js";
import { kindUnion } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { intrinsicPointer, intrinsicStringSpan, intrinsicStaticOrigin, intrinsicReceiver } from "../tree/intrinsic.js";
import { settle } from "./expressions/places.js";
import { movedOut } from "./slots/moved.js";
import { type Frame } from "./frame/frame.js";
import { exposed, heldOf } from "./frame/held.js";
import type { Reading } from "./frame/source.js";
import {
    type Signature,
    Device,
    Host,
    Ordinary,
    Executor,
    ConstructorBody,
    type SelectedBody,
} from "@program/targets/control/bodies";
import { type borrow, Error, is, move, type uint32, type mut } from "@platform/core";
import { fixedCapture } from "./types/fixed.js";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { Binding } from "../tree/binding.js";
import {
    type Type,
    OriginOf,
    PlaceType,
    originRead,
    originChange,
    Associated,
    conventionOwn,
    conventionPlace,
    conventionRead,
    readOrigin,
    SignatureInput,
    Outcome,
    Parameter,
    OriginOfPlaces,
} from "../tree/type.js";
import { load, member, reference, type ExpressionId } from "./frame/expression.js";
import { capturedInput, capturedName, captureName } from "./types/environment.js";
import { needsFrame } from "../selection/frames.js";
import {
    carriedInput,
    leadsReads,
    parameterInput,
    storedAccess,
    storedContent,
    storedInput,
    storedView,
    textInput,
} from "./types/carried.js";
import { loopParameter } from "./frame/arguments.js";
import {
    boundContent,
    cellInput,
    changesLoans,
    closedInput,
    declaredInput,
    declaredType,
    inferredType,
    inferredView,
    interfaceLoan,
    loanRecord,
    spanFrom,
    usesOrigin,
    wildcard,
    openInput,
    ownChanges,
    ownReads,
    readFrom,
    readLoan,
    resultPointer,
    resultType,
    viewOrigins,
    whichType,
    wholeInput,
    wholeResult,
} from "./types/typing.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import { attrCname, attrDeprecated, attrInline } from "@program/rows/attributes";
import { runtimeFailure, runtimeReadof } from "../runtime/catalog.js";
import { receiver } from "../tree/expression.js";
import { Deprecation, RoutineLabels, Routine } from "../tree/routine.js";
import type { Block } from "../tree/block.js";
import type { Run } from "../tree/run.js";
import type { Link } from "./frame/link.js";

export function bindInputs(reading: Reading, frame: mut<Frame>): Run<Parameter> {
    let inputs = new IdList<Parameter>();
    const sig: borrow<Signature> = reading.body.signature;
    const identity = reading.body.id;
    if (is<Device>(reading.body.domain)) {
        const at = frame.link.tree.bindings.add(new Binding("position"));
        const module = frame.link.current().provider;
        const binding = frame.link.library(module, "At");
        const type = frame.link.plain(binding);
        inputs.append(frame.link.tree.parameters.add(new Parameter(conventionRead, at, type)));
        frame.position = reference(frame.link.tree, at);
        for (let i: uint32 = 0; i < rowCount(sig.captures); i += 1) {
            const name = frame.link.tree.bindings.add(new Binding(captureName(i)));
            const form = fixedCapture(frame.link, reading.body.number, i);
            inputs.append(frame.link.tree.parameters.add(new Parameter(conventionRead, name, form)));
            const value = reference(frame.link.tree, name);
            frame.bind(rowAt(sig.captures, i), value);
        }
    }
    if (is<ConstructorBody>(reading.body.form) && is<Id<InstanceKey>>(identity)) {
        const number = frame.link.names.constructors.number(identity);
        if (number !== 0) {
            const which = whichType(frame.link, number);
            const name = frame.link.tree.bindings.add(new Binding("which"));
            inputs.append(frame.link.tree.parameters.add(new Parameter(conventionRead, name, which)));
        }
    }
    if (is<Host>(reading.body.domain) && rowCount(sig.captures) !== 0) {
        if (!is<Id<ClosureKey>>(identity)) {
            throw new Error("Host captures require a selected closure");
        }
        frame.environment = capturedInput(frame.link, identity, inputs);
    }
    for (let i: uint32 = 0; i < rowCount(sig.implicit); i += 1) {
        const input = rowAt(sig.implicit, i);
        if (is<Executor>(input.purpose)) {
            const loop = loopParameter(frame.link, inputs);
            frame.loop = loop;
            frame.bind(input.binding, loop);
        } else {
            const environment = frame.environment;
            if (environment === null) {
                throw new Error("No selected host capture environment");
            }
            frame.bind(input.binding, environment);
        }
    }
    const object = sig.receiver;
    if (object !== null) {
        const id = reading.body.id;
        if (is<Id<InstanceKey>>(id) && frame.link.names.methods.name(id) !== null && is<Host>(reading.body.domain)) {
            const self = frame.link.tree.addExpression(receiver);
            frame.bind(object, self);
        } else {
            parameter(reading, frame, object, inputs, 0);
        }
    }
    const form = reading.body.form;
    if (is<ConstructorBody>(form)) {
        const self = frame.link.tree.addExpression(receiver);
        frame.bind(form.receiver, self);
    }
    const outer = frame.environment;
    if (outer !== null) {
        const environment = readsCaptured(frame, sig) ? framedEnvironment(frame) : outer;
        for (let i: uint32 = 0; i < rowCount(sig.captures); i += 1) {
            const capture = rowAt(sig.captures, i);
            const home = rowAt(frame.storage, capture.position);
            if (home.field !== null && !home.guarded) {
                frame.fields.replace(capture.position, 1);
                continue;
            }
            const field = member(frame.link.tree, environment, captureName(i));
            const row = reading.body.binding(capture);
            const held = heldOf(frame.link, row.declared, row.type, row.mode);
            const captured = exposed(frame.link, field, held);
            frame.bind(capture, captured);
            if (is<Id<ClosureKey>>(identity) && frame.link.layout.environments.kept(identity, i)) {
                frame.captured.replace(capture.position, 1);
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(sig.parameters); i += 1) {
        parameter(reading, frame, rowAt(sig.parameters, i), inputs, object === null ? i : i + 1);
    }
    const parameters = frame.link.tree.parameters.run(inputs);
    const from = resultOrigin(frame.link, reading.body, parameters);
    frame.resultOrigin = from;
    return parameters;
}

// Whether a suspended body reads a capture that has no field of its own in the frame. The frame then keeps the environment.
export function readsCaptured(frame: Frame, signature: Signature): boolean {
    if (!needsFrame(frame.body)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(signature.captures); i += 1) {
        const home = rowAt(frame.storage, rowAt(signature.captures, i).position);
        if (home.field === null || home.guarded) {
            return true;
        }
    }
    return false;
}

// self.captured[]
function framedEnvironment(frame: mut<Frame>): ExpressionId {
    const self = frame.link.tree.addExpression(receiver);
    const field = member(frame.link.tree, self, capturedName);
    return load(frame.link.tree, field, true);
}

// Source parameters are the suffix after any generated environment, loop or constructor selector.
function inputName(link: Link, inputs: Run<Parameter>, at: uint32): Id<Binding> {
    const id = link.tree.parameters.item(inputs, at);
    return link.tree.parameters.at(id).binding;
}

function listed(names: IdList<Binding>, binding: Id<Binding>): boolean {
    for (let index: uint32 = 0; index < names.count(); index += 1) {
        if (names.at(index).same(binding)) {
            return true;
        }
    }
    return false;
}

function resultOrigin(link: mut<Link>, body: SelectedBody, inputs: Run<Parameter>): Id<Type> | null {
    const signature: borrow<Signature> = body.signature;
    const result = signature.result;
    if (!is<Host>(body.domain) || !is<Ordinary>(body.form)) {
        return null;
    }
    const ownedRead = result.mode.owned();
    if (ownedRead) {
        const record = onlyArm(link.program, result.type) ?? result.type;
        if (!loanRecord(link, record) || changesLoans(link, record) || !ownReads(link, record)) {
            return null;
        }
    }
    const key = body.id;
    const method = is<Id<InstanceKey>>(key) && link.names.methods.name(key) !== null;
    const first = inputs.count - rowCount(signature.parameters);
    let receiver = false;
    let mutable = false;
    let pointers = false;
    let names = new IdList<Binding>();
    // The origins that a pointer, a view or an interface value carries.
    let values = new IdList<Type>();
    const count = link.program.types.binding(result.origins).count();
    if (ownedRead && count === 0) {
        return independentReturn(link, body) ? link.plain(intrinsicStaticOrigin) : null;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const row = link.program.types.binding(result.origins).at(i);
        const position = row.parameter;
        const source = position === null ? signature.receiver : rowAt(signature.parameters, position);
        if (source === null) {
            throw new Error("Result origin has no receiver");
        }
        const self = position === null && method;
        mutable = mutable || body.binding(source).mode.mutable();
        const carried = row.carried;
        if (ownedRead && body.binding(source).mode.owned()) {
            return null;
        }
        if (ownedRead && carried) {
            // The origin of the enclosing handle cannot stand for the read stored in it.
            if (!ownReads(link, body.binding(source).type)) {
                return null;
            }
            if (self) {
                values.append(link.plain(originRead));
            } else {
                const name = inputName(link, inputs, position === null ? first - 1 : first + position);
                const owner = link.plain(name);
                values.append(link.plain(new Associated(owner, originRead.name)));
            }
            continue;
        }
        if (!carried && count === 1 && !self && result.mode.read() && position !== null) {
            const name = inputName(link, inputs, first + position);
            const projected = returnedField(link, body, source, name);
            if (projected !== null) {
                return projected;
            }
        }
        if (carried && count === 1) {
            if (self) {
                return link.plain(result.mode.mutable() ? originChange : originRead);
            }
            const name = inputName(link, inputs, position === null ? first - 1 : first + position);
            const owner = link.plain(name);
            const record = loanRecord(link, body.binding(source).type);
            return link.plain(new Associated(owner, record ? originRead.name : "origin"));
        }
        if (self) {
            receiver = true;
        } else {
            const at = position === null ? first - 1 : first + position;
            const name = inputName(link, inputs, at);
            const input = link.tree.parameters.item(inputs, at);
            // A place that Mojo keeps at its address is a reference, whose access Mojo infers.
            mutable = mutable || link.tree.parameters.at(input).convention.same(conventionPlace);
            const given = body.binding(source);
            const own = ownOrigins(link, given.type, given.mode, input);
            // Mojo infers whether an input pointer can change its value. The result only reads it.
            pointers = pointers || cellInput(link, given.type, given.mode);
            if (own !== null) {
                for (let j: uint32 = 0; j < own.count(); j += 1) {
                    values.append(own.at(j));
                }
            } else if (!listed(names, name)) {
                names.append(name);
            }
        }
    }
    if (values.count() !== 0) {
        return joinedValues(link, values, names, receiver, pointers);
    }
    if (!receiver && names.count() === 0) {
        return link.plain(intrinsicStaticOrigin);
    }
    const run = link.tree.bindings.run(names);
    return link.plain(new OriginOf(receiver, run, ownedRead || (mutable && result.mode.read())));
}

// The origins of an input that is itself a loan, which has no place of its own in the caller. Null for a place.
function ownOrigins(link: mut<Link>, type: TypeId, mode: PassingMode, input: Id<Parameter>): IdList<Type> | null {
    let result = new IdList<Type>();
    const binding = link.tree.parameters.at(input).binding;
    const owner = link.plain(binding);
    const form = link.tree.types.at(link.tree.parameters.at(input).type);
    const word = form.name;
    if (is<Id<Binding>>(word) && word.same(link.runtime(runtimeReadof))) {
        result.append(link.tree.types.item(form.inputs, 1));
        return move(result);
    }
    if (interfaceLoan(link, type, mode)) {
        result.append(link.plain(new Associated(owner, originRead.name)));
        return move(result);
    }
    if (cellInput(link, type, mode)) {
        result.append(link.plain(new Associated(owner, "origin")));
        return move(result);
    }
    if (
        !mode.read() ||
        !link.tree.parameters.at(input).convention.same(conventionOwn) ||
        !link.program.types.kind(type).same(kindUnion)
    ) {
        return null;
    }
    const count = viewOrigins(link, type);
    for (let i: uint32 = 0; i < count; i += 1) {
        result.append(link.plain(new Associated(owner, readOrigin(i).name)));
    }
    return move(result);
}

// source.origin_r, or origin_of(source.origin_r, rows)
function joinedValues(
    link: mut<Link>,
    values: IdList<Type>,
    names: IdList<Binding>,
    receiver: boolean,
    pointer: boolean,
): Id<Type> {
    if (values.count() === 1 && names.count() === 0 && !receiver && !pointer) {
        return values.at(0);
    }
    let places = new IdList<Type>();
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        places.append(values.at(i));
    }
    if (receiver) {
        places.append(link.plain(intrinsicReceiver));
    }
    for (let i: uint32 = 0; i < names.count(); i += 1) {
        places.append(link.plain(names.at(i)));
    }
    const run = link.tree.types.run(places);
    return link.plain(new OriginOfPlaces(run, true));
}

// A loan from inside one record also has the origins that this record carries: `Pointer[Row[this.origin_r], origin_of(this)]`.
function carriedResult(link: mut<Link>, body: SelectedBody, inputs: Run<Parameter>, type: Id<Type>): Id<Type> {
    const signature: borrow<Signature> = body.signature;
    const origins = link.program.types.binding(signature.result.origins);
    if (origins.count() !== 1 || origins.at(0).carried) {
        return type;
    }
    const position = origins.at(0).parameter;
    const source = position === null ? signature.receiver : rowAt(signature.parameters, position);
    if (source === null) {
        return type;
    }
    const owner = body.binding(source).type;
    if (!loanRecord(link, owner)) {
        return type;
    }
    const key = body.id;
    const method = is<Id<InstanceKey>>(key) && link.names.methods.name(key) !== null;
    let read = link.plain(originRead);
    let receiver: Id<Type> | null = null;
    if (position !== null || !method) {
        const first = inputs.count - rowCount(signature.parameters);
        const name = inputName(link, inputs, position === null ? first - 1 : first + position);
        const record = link.plain(name);
        read = link.plain(new Associated(record, originRead.name));
        receiver = record;
    }
    const reads = ownReads(link, owner) ? read : null;
    const value = readFrom(link, type, reads, null);
    return ownChanges(link, owner) ? objectOrigins(link, owner, value, receiver) : value;
}

// Several fields may borrow from the same place. Only that place supplies their common origin.
function ownedResult(link: mut<Link>, body: SelectedBody, inputs: Run<Parameter>, type: Id<Type>): Id<Type> {
    const signature: borrow<Signature> = body.signature;
    const rows = link.program.types.binding(signature.result.origins);
    if (rows.count() === 0) {
        return type;
    }
    const position = rows.at(0).parameter;
    const carried = rows.at(0).carried;
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        const row = rows.at(i);
        const other = row.parameter;
        if (row.carried !== carried || (position === null ? other !== null : other === null || other !== position)) {
            return type;
        }
    }
    const source = position === null ? signature.receiver : rowAt(signature.parameters, position);
    if (source === null) {
        return type;
    }
    const input = body.binding(source);
    if (carried && position !== null && input.mode.owned() && input.type.same(signature.result.type)) {
        const first = inputs.count - rowCount(signature.parameters);
        const parameter = link.tree.parameters.at(link.tree.parameters.item(inputs, first + position));
        if (usesOrigin(link, parameter.type, true) || link.tree.types.at(parameter.type).inputs.count === 0) {
            const binding = parameter.binding;
            return link.plain(new PlaceType(binding, null, false));
        }
        return parameter.type;
    }
    const key = body.id;
    const self = position === null && is<Id<InstanceKey>>(key) && link.names.methods.name(key) !== null;
    if (!usesOrigin(link, type, true) || carried || !input.mode.mutable()) {
        return type;
    }
    let names = new IdList<Binding>();
    if (!self) {
        const first = inputs.count - rowCount(signature.parameters);
        names.append(inputName(link, inputs, position === null ? first - 1 : first + position));
    }
    const run = link.tree.bindings.run(names);
    const origin = link.plain(new OriginOf(self, run, false));
    const read = usesOrigin(link, type, false) ? link.plain(new OriginOf(self, run, true)) : null;
    return readFrom(link, type, read, origin);
}

export function sourceRoutine(
    link: mut<Link>,
    body: SelectedBody,
    inputs: Run<Parameter>,
    code: Block,
    from: Id<Type> | null,
): Routine {
    const result = body.signature.result;
    const key = body.id;
    const declared =
        link.variables !== null && is<Id<InstanceKey>>(key) ? link.names.families.source.result(key) : null;
    let output: Id<Type> | null = null;
    if (!is<ConstructorBody>(body.form)) {
        if (declared !== null && link.program.types.at(declared).open) {
            output = boundContent(link, declared, result.type, result.mode, from);
        } else if (wholeResult(link, body.number, result.type, result.mode)) {
            if (from === null) {
                output = resultPointer(link, result.type);
            } else {
                const value = declaredType(link, null, result.type);
                output = link.typeOf2(intrinsicPointer, value, from);
            }
        } else if (from !== null) {
            output = boundContent(link, null, result.type, result.mode, from);
        } else {
            output = resultType(link, result.type, result.mode.owned(), result.mode.mutable());
        }
    }
    if (from !== null && output !== null) {
        output = result.mode.owned() ? readFrom(link, output, from, null) : carriedResult(link, body, inputs, output);
    } else if (
        output !== null &&
        result.mode.owned() &&
        is<Ordinary>(body.form) &&
        is<Host>(body.domain) &&
        loanRecord(link, onlyArm(link.program, result.type) ?? result.type) &&
        wildcard(link, output)
    ) {
        output = ownedResult(link, body, inputs, output);
    }
    const error =
        body.signature.fails && is<Host>(body.domain) ? (link.stepError ?? link.runtimeType(runtimeFailure)) : null;
    const outcome = new Outcome(output, error);
    if (!is<Id<InstanceKey>>(key) || link.program.attributes.count() === 0) {
        return new Routine(inputs, outcome, code, false, null);
    }
    const id = key;
    const subject = link.program.instance(id).origin;
    const inline = link.program.attributes.find(subject, attrInline) !== null;
    const name = is<Host>(body.domain) ? link.program.attributes.find(subject, attrCname) : null;
    const old = link.program.attributes.find(subject, attrDeprecated);
    const signature = link.program.instance(id).signature;
    let notes = new IdList<Deprecation>();
    const first: uint32 = signature.receiver ? 1 : 0;
    for (let i: uint32 = first; i < signature.inputs.count; i += 1) {
        const row = link.program.attributes.parameter(subject, i - first, attrDeprecated);
        if (row === null) {
            continue;
        }
        const note = new Deprecation(i - first, row.member, link.program.attributes.text(row));
        notes.append(link.tree.notes.add(note));
    }
    if (old === null && name === null && notes.count() === 0) {
        return new Routine(inputs, outcome, code, inline, null);
    }
    const symbol = name === null ? null : link.program.attributes.text(name);
    const message = old === null ? null : link.program.attributes.text(old);
    const labels = new RoutineLabels(symbol, message, link.tree.notes.run(notes));
    return new Routine(inputs, outcome, code, inline, labels);
}

// A constructor stores each mutable input under its own declared origin.
function retained(frame: mut<Frame>, id: BindingRef): Id<Type> | null {
    const change = storedAccess(frame.link, frame.body, id);
    const row = frame.body.binding(id);
    if (change === null || cellInput(frame.link, row.type, row.mode)) {
        return null;
    }
    return change ? storedOrigin(frame.link, frame.body, id) : frame.link.plain(originRead);
}

function retainedView(frame: mut<Frame>, id: BindingRef): Id<Type> {
    const row = frame.body.binding(id);
    const form = storedContent(frame.link, row.declared, row.type, row.mode);
    return inputOrigins(frame.link, frame.body, id, form);
}

// A stored record shares its origins with the object: headers: Headers[Self.origin_r, Self.headers_index_origin].
function recordInput(frame: mut<Frame>, id: BindingRef, change: boolean): Id<Type> {
    const row = frame.body.binding(id);
    const caller = frame.link.genericRoutine;
    if (caller !== null && row.declared !== null) {
        const operations: borrow<Operations> = frame.link.names.families.contracts.operands;
        for (let i: uint32 = 0; i < operations.count(caller); i += 1) {
            if (operations.at(caller, i).declared.same(row.declared)) {
                return declaredType(frame.link, row.declared, row.type);
            }
        }
    }
    const argument = boundArgument(frame.link, frame.body.signature.result.type, row.declared);
    if (argument !== null) {
        return argument;
    }
    const read = leadsReads(frame.link, frame.body, id);
    const stores = change && changesLoans(frame.link, frame.body.signature.result.type);
    if (!read && (!stores || !changesLoans(frame.link, row.type))) {
        if (
            !row.mode.read() &&
            hasChangeSlots(frame.link, row.type) &&
            frame.link.names.records.order(frame.body).writesThrough.at(id.position) !== 0
        ) {
            const value = declaredType(frame.link, row.declared, row.type);
            return argumentOrigins(frame.link, row.type, value, null);
        }
        return inferredType(frame.link, row.declared, row.type);
    }
    const closed = declaredType(frame.link, row.declared, row.type);
    const reads = read ? frame.link.plain(originRead) : null;
    const value = readFrom(frame.link, closed, reads, null);
    return inputOrigins(frame.link, frame.body, id, value);
}

// key: ReadOf[Self.K, origin_key]. A constructor that stores the loan names the origin of its object.
function lentParameter(frame: mut<Frame>, id: BindingRef, inputs: mut<IdList<Parameter>>): ExpressionId {
    const row = frame.body.binding(id);
    const type = declaredType(frame.link, row.declared, row.type);
    const word: string = row.name ?? "value";
    const stored = retained(frame, id);
    const origin = stored ?? frame.link.loanOrigin(word);
    const name = frame.name(id);
    const form = readLoan(frame.link, type, origin);
    inputs.append(frame.link.tree.parameters.add(new Parameter(conventionRead, name, form)));
    frame.link.tree.markLoan(name, type);
    const value = reference(frame.link.tree, name);
    if (rowAt(frame.storage, id.position).field === null) {
        frame.bind(id, value);
    }
    return value;
}

function parameter(
    reading: Reading,
    frame: mut<Frame>,
    id: BindingRef,
    inputs: mut<IdList<Parameter>>,
    position: uint32,
): ExpressionId {
    const row = reading.body.binding(id);
    if (row.supplier !== null) {
        const type = rowAt(frame.storage, id.position).type;
        if (type === null) {
            throw new Error("Missing fixed device parameter type");
        }
        const name = frame.name(id);
        const mode = row.mode.owned() ? conventionOwn : conventionRead;
        inputs.append(frame.link.tree.parameters.add(new Parameter(mode, name, type)));
        const value = reference(frame.link.tree, name);
        frame.bind(id, value);
        return value;
    }
    if (parameterInput(frame.link, reading.body, id)) {
        return lentParameter(frame, id, inputs);
    }
    const whole = row.mode.read() && wholeInput(frame.link, row.type, reading.body.number, position);
    if (whole) {
        frame.useView(id, false);
    }
    const origin = row.mode.owned() ? null : retained(frame, id);
    const cell = cellInput(frame.link, row.type, row.mode);
    const carried =
        carriedInput(frame.link, reading.body, id) || (cell && storedAccess(frame.link, reading.body, id) !== null);
    const span = textInput(frame.link, reading.body, id);
    const form = span
        ? new SignatureInput(conventionRead, frame.link.plain(intrinsicStringSpan))
        : whole
          ? new SignatureInput(conventionRead, declaredType(frame.link, row.declared, row.type))
          : carried
            ? storedInput(frame.link, reading.body, id)
            : declaredInput(frame.link, row.declared, row.type, row.mode);
    const local = rowAt(frame.storage, id.position).field === null;
    const kept = local && row.mode.owned() && frame.kept(id);
    const name = kept ? frame.link.localName(row.name) : frame.name(id);
    if (span) {
        frame.link.tree.markText(name, true);
    }
    const maybe = origin !== null && loanForm(reading.program, row.type, row.mode.mutable()).same(loanMaybe);
    // A record with an own address comes as a pointer to it.
    const record = loanRecord(frame.link, row.type) && !cell && !carried;
    const view =
        row.mode.read() &&
        form.convention.same(conventionOwn) &&
        !loanForm(reading.program, row.type, false).same(loanMaybe);
    const object = storedView(frame.link, reading.body, id);
    const type =
        span && origin !== null
            ? frame.link.typeOf1(intrinsicStringSpan, origin)
            : maybe
              ? boundContent(frame.link, row.declared, row.type, row.mode, origin)
              : record
                ? recordInput(frame, id, origin !== null)
                : object
                  ? retainedView(frame, id)
                  : view
                    ? inferredView(frame.link, row.type, row.declared)
                    : form.type;
    let offered = span ? type : kept ? closedInput(frame.link, type) : openInput(frame.link, type);
    if (
        !frame.link.inDevice() &&
        row.mode.mutable() &&
        loanForm(reading.program, row.type, true).same(loanView) &&
        usesOrigin(frame.link, offered, true)
    ) {
        const owner = origin ?? frame.link.writableOrigin();
        offered = spanFrom(frame.link, offered, owner);
    }
    let formal = new Parameter(form.convention, name, offered);
    if (!span && !maybe && !object && origin !== null) {
        formal.referenceOrigin = origin;
    }
    const item = frame.link.tree.parameters.add(formal);
    inputs.append(item);
    const value = reference(frame.link.tree, name);
    if (kept) {
        const incoming = movedOut(frame.link, row.type, value);
        settle(reading, frame, id, incoming);
    } else if (local) {
        const place = cellInput(frame.link, row.type, row.mode) ? load(frame.link.tree, value, false) : value;
        frame.bind(id, place);
    }
    return value;
}
