import { resultOrigins } from "../frame/origins.js";
import { conformances } from "./contracts.js";
import { attach } from "../frame/comments.js";
import { siteOf } from "@program/targets/refusal";
import { Host } from "@program/targets/control/bodies";
import { Cleanup, type Field } from "@core/storage/layout";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { attrAlign, attrDeprecated } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { identity } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicBool, intrinsicOptional, intrinsicTuple } from "../../tree/intrinsic.js";
import { type Expression, receiver } from "../../tree/expression.js";
import { copyNever, copyWritten, Method, StructField, StructItem, StructLabels } from "../../tree/item.js";
import { Deprecation, Routine } from "../../tree/routine.js";
import { Assign, Evaluate, Return, type Statement } from "../../tree/statement.js";
import {
    Outcome,
    Parameter,
    Type,
    conventionChange,
    conventionEnd,
    conventionMake,
    conventionOwn,
    conventionRead,
    originRead,
} from "../../tree/type.js";
import { closeEnd, Endings, hooked, openEnd, structForm } from "../releases/ending.js";
import { stepping } from "../releases/step.js";
import {
    type ExpressionId,
    invoke,
    invoke1,
    member,
    method0,
    reference,
    take,
    typeValue,
    truth,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { packedInput, storage, storedField, PackedValue } from "../values/packed.js";
import { movedOut } from "../slots/moved.js";
import { writeBody } from "../body.js";
import { fieldType, readFrom, ownReads, receiverType, separatePart, separateParts, whichType } from "./typing.js";

// Pointer comparison needs nonempty, addressable storage for every owner.
function emptyReference(link: Link, type: TypeId): boolean {
    return identity(link.program, type) && link.layout.fields.count(type) === 0;
}

function withIdentity(link: mut<Link>, routine: Routine): Routine {
    let statements = new IdList<Statement>();
    const self = link.tree.addExpression(receiver);
    const place = member(link.tree, self, "identity_byte");
    const value = truth(link.tree, false);
    statements.append(link.tree.addStatement(new Assign(place, value)));
    for (let i: uint32 = 0; i < routine.body.count; i += 1) {
        statements.append(link.tree.statementId(routine.body, i));
    }
    const body = link.tree.block(statements);
    return new Routine(routine.parameters, routine.outcome, body, routine.inlined, routine.labels);
}

// The fields in the order of the program.
function fields(link: mut<Link>, type: TypeId, notes: mut<IdList<Deprecation>>): IdList<StructField> {
    const count = link.layout.fields.count(type);
    let rows = new IdList<StructField>();
    if (emptyReference(link, type)) {
        const byte = link.plain(intrinsicBool);
        rows.append(link.tree.fields.add(new StructField("identity_byte", byte)));
    }
    link.inside = true;
    for (let position: uint32 = 0; position < count; position += 1) {
        const plan = link.program.packed(type);
        const logical = plan === null ? position : plan.at(position).logical;
        const field: Field = link.layout.fields.at(type, logical);
        const form = storage(link, type, logical) ?? fieldType(link, type, logical);
        const property = link.tree.fields.add(new StructField(link.names.structs.field(type, field.name), form));
        rows.append(property);
        const origin = field.origin;
        if (origin === null) {
            continue;
        }
        attach(link.tree.properties, link.program.comments(siteOf(link.program, origin)), property, property);
        const old = link.program.attributes.find(origin, attrDeprecated);
        if (old !== null) {
            notes.append(link.tree.notes.add(new Deprecation(position, field.name, link.program.attributes.text(old))));
        }
    }
    link.inside = false;
    return move(rows);
}

// def release[E: Raised = Never](deinit self) raises E: the hook, then the planned fields, the last one first. Mojo releases
// the others at the end.
function releasing(link: mut<Link>, type: TypeId): Method {
    const head = openEnd(link, link.layout.ends.looped(type));
    let endings = new Endings();
    const cleanup = link.program.types.open(type) ? null : link.program.cleanup(type);
    const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
    if (hook !== null && link.names.reached(hook)) {
        const value = link.tree.addExpression(receiver);
        const call = hooked(link, hook, value, head.loop);
        const throws = link.layout.hook(type).throws;
        endings.native(link, new Evaluate(call, true), throws);
    }
    for (let position = link.layout.fields.count(type); position > 0; position -= 1) {
        const field: Field = link.layout.fields.at(type, position - 1);
        const inside = link.layout.fields.declared(type, position - 1);
        if (!field.content.owned() || !link.layout.ended(inside)) {
            continue;
        }
        const name = link.names.structs.field(type, field.name);
        endings.endField(link, name, inside, head.loop);
    }
    return closeEnd(link, head, endings.finish(link));
}

function constructedType(link: mut<Link>, type: TypeId, receiver: Id<Type>): Id<Type> {
    const reads = ownReads(link, type) ? link.plain(originRead) : null;
    const viewed = readFrom(link, receiver, reads, null);
    return resultOrigins(link, type, viewed);
}

// def __init__(out self, which: Which[1], …)
function making(link: mut<Link>, program: Program, layout: Layout, id: InstanceId, type: TypeId): Method {
    const number = layout.bodies.instance(id);
    link.enterRoutine(number, true);
    const routine = writeBody(link, program, layout.selected, number, new Host());
    const initialized = emptyReference(link, type) ? withIdentity(link, routine) : routine;
    let result: Id<Type> | null = null;
    if (link.joinsChanges()) {
        const receiver = receiverType(link, type);
        result = constructedType(link, type, receiver);
    }
    let method = new Method("__init__", conventionMake, result, initialized);
    const own = link.added();
    method.variables = link.signature(own);
    return method;
}

// What a field gives up.
function fieldOut(link: mut<Link>, type: TypeId, position: uint32, place: ExpressionId): ExpressionId {
    const field: Field = link.layout.fields.at(type, position);
    if (!field.content.owned()) {
        return place;
    }
    return movedOut(link, link.layout.fields.declared(type, position), place);
}

// def __init__(out self, which: Which[2], var x: Int32, …): every field, for a constant or copy
function filling(link: mut<Link>, type: TypeId, number: uint32): Method {
    const which = link.tree.bindings.add(new Binding("which"));
    const marked = whichType(link, number);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, which, marked)));
    let statements = new IdList<Statement>();
    const count = link.layout.fields.count(type);
    for (let position: uint32 = 0; position < count; position += 1) {
        const field: Field = link.layout.fields.at(type, position);
        link.inside = true;
        const form = fieldType(link, type, position);
        link.inside = false;
        const name = link.names.structs.field(type, field.name);
        const binding = link.tree.bindings.add(new Binding(name));
        inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, binding, form)));
        const place = reference(link.tree, binding);
        const given = fieldOut(link, type, position, place);
        const value = packedInput(link, type, position, given);
        const object = link.tree.addExpression(receiver);
        const target = member(link.tree, object, name);
        statements.append(link.tree.addStatement(new Assign(target, value)));
    }
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(inputs);
    const routine = new Routine(parameters, new Outcome(null, null), body, false, null);
    const initialized = emptyReference(link, type) ? withIdentity(link, routine) : routine;
    return new Method("__init__", conventionMake, null, initialized);
}

// §36.1. Move every nontrivial field from the consuming receiver, in order.
function unpacking(link: mut<Link>, type: TypeId, name: string): Method {
    const object = link.tree.addExpression(receiver);
    const separate = separateParts(link, type);
    let inputs = new IdList<Parameter>();
    let statements = new IdList<Statement>();
    let members = new IdList<Type>();
    let values = new IdList<Expression>();
    link.inside = true;
    const count = link.layout.fields.count(type);
    for (let i: uint32 = 0; i < count; i += 1) {
        const row = link.layout.fields.at(type, i);
        const form = fieldType(link, type, i);
        const place = member(link.tree, object, link.names.structs.field(type, row.name));
        const stored = storedField(link, type, i, place, row.type);
        const value = is<PackedValue>(stored) ? stored.value : fieldOut(link, type, i, place);
        if (separate && separatePart(link, type, i)) {
            const binding = link.localName(row.name);
            const optional = link.typeOf1(intrinsicOptional, form);
            inputs.append(link.tree.parameters.add(new Parameter(conventionChange, binding, optional)));
            const target = reference(link.tree, binding);
            const empty = take(link.tree, target);
            const end = method0(link.tree, empty, "deinit_assert_empty");
            statements.append(link.tree.addStatement(new Evaluate(end, true)));
            const make = typeValue(link.tree, optional);
            const filled = invoke1(link.tree, make, value);
            statements.append(link.tree.addStatement(new Assign(target, filled)));
        } else {
            members.append(form);
            values.append(value);
        }
    }
    link.inside = false;
    let result: Id<Type> | null = null;
    if (members.count() === 1) {
        result = members.at(0);
        statements.append(link.tree.addStatement(new Return(values.at(0))));
    } else if (members.count() > 1) {
        const types = link.tree.types.run(members);
        const tuple = link.tree.types.add(new Type(intrinsicTuple, types));
        result = tuple;
        const make = typeValue(link.tree, tuple);
        const value = invoke(link.tree, make, values);
        statements.append(link.tree.addStatement(new Return(value)));
    }
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(inputs);
    return new Method(name, conventionEnd, null, new Routine(parameters, new Outcome(result, null), body, false, null));
}

// The struct of a class or a record, with its constructors and its release.
export function writeStruct(link: mut<Link>, program: Program, layout: Layout, type: TypeId): void {
    const binding = link.struct(type);
    link.enterStruct(type);
    const header = link.header();
    const declaration = program.classLayout(type);
    if (declaration !== null) {
        attach(link.tree.declarations, program.comments(siteOf(program, declaration.origin)), binding, binding);
    }
    // Mojo copies the constants of a module into static memory.
    const copies = link.layout.copyable(link.program, type) ? copyWritten : copyNever;
    let form = structForm(link, type, copies);
    form.contracts = conformances(link, type);
    let notes = new IdList<Deprecation>();
    const rows = fields(link, type, notes);
    let methods = new IdList<Method>();
    for (let next = link.names.constructors.first(type); next !== null; next = link.names.constructors.after(next)) {
        const method = making(link, program, layout, next, type);
        const memberId = link.tree.methods.add(method);
        attach(link.tree.members, program.comments(siteOf(program, program.instance(next).origin)), memberId, memberId);
        methods.append(memberId);
    }
    if (methods.count() === 0 && emptyReference(link, type)) {
        const parameters = link.tree.parameters.run(new IdList<Parameter>());
        const body = link.tree.block(new IdList<Statement>());
        const routine = new Routine(parameters, new Outcome(null, null), body, false, null);
        const method = new Method("__init__", conventionMake, null, withIdentity(link, routine));
        methods.append(link.tree.methods.add(method));
    }
    const transfer = link.names.methods.transfer(type);
    if (transfer !== null) {
        const method = unpacking(link, type, transfer);
        methods.append(link.tree.methods.add(method));
    }
    for (let i = link.names.methods.first(type); i !== 0; i = link.names.methods.after(i)) {
        const id = new Id<InstanceKey>(i - 1);
        const name = link.names.methods.name(id);
        if (name === null) {
            throw new Error("A selected method must have a name");
        }
        const inputs = program.instance(id).signature.inputs;
        const access = program.input(program.at(inputs, 0)).content;
        const number = layout.bodies.instance(id);
        link.enterRoutine(number, true);
        const body = writeBody(link, program, layout.selected, number, new Host());
        const convention = access.owned() ? conventionEnd : access.mutable() ? conventionChange : conventionRead;
        let method = new Method(name, convention, null, body);
        const own = link.added();
        method.variables = link.signature(own);
        const memberId = link.tree.methods.add(method);
        attach(link.tree.members, program.comments(siteOf(program, program.instance(id).origin)), memberId, memberId);
        methods.append(memberId);
    }
    const whole = link.names.constructors.whole(type);
    if (whole !== null) {
        const method = filling(link, type, whole);
        methods.append(link.tree.methods.add(method));
    }
    const end = form.end;
    if (end !== null && end.trait !== null) {
        const method = releasing(link, type);
        methods.append(link.tree.methods.add(method));
    }
    if (form.depth !== null) {
        const method = stepping(link, type);
        methods.append(link.tree.methods.add(method));
    }
    const all = link.tree.fields.run(rows);
    const functions = link.tree.methods.run(methods);
    const labels = structLabels(link, type, notes);
    let item = new StructItem(binding, form, all, functions, labels);
    item.variables = header;
    link.item(item);
    link.leave();
}

function structLabels(link: mut<Link>, type: TypeId, notes: IdList<Deprecation>): StructLabels | null {
    const row = link.program.classLayout(type);
    if (row === null) {
        return null;
    }
    const aligned = link.program.attributes.find(row.origin, attrAlign);
    const old = link.program.attributes.find(row.origin, attrDeprecated);
    const plan = link.program.packed(type);
    if (plan === null && aligned === null && old === null && notes.count() === 0) {
        return null;
    }
    const alignment =
        plan !== null ? plan.alignment() : aligned === null ? null : link.program.attributes.alignment(aligned);
    const message = old === null ? null : link.program.attributes.text(old);
    return new StructLabels(alignment, message, link.tree.notes.run(notes));
}
