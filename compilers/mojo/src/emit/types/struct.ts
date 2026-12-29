import { Cleanup, type Field } from "@core/storage/layout";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { attrAlign, attrDeprecated } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldRun, fieldName } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { runtimeFailure, runtimePlaceas } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicTuple } from "../../tree/intrinsic.js";
import { type Expression, receiver } from "../../tree/expression.js";
import { copyNever, copyWritten, Method, StructField, StructItem, StructLabels } from "../../tree/item.js";
import { Deprecation, Routine } from "../../tree/routine.js";
import { Assign, Evaluate, Return, type Statement } from "../../tree/statement.js";
import {
    Parameter,
    conventionChange,
    conventionEnd,
    conventionMake,
    conventionOwn,
    conventionRead,
    Outcome,
    Type,
} from "../../tree/type.js";
import { reportConstructor } from "../adapters/fault.js";
import { applied } from "../adapters/apply.js";
import { endField, Endings, hooked, structForm } from "../releases/ending.js";
import { type ExpressionId, invoke, member, reference, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { packedInput, storage, storedField, PackedValue } from "../values/packed.js";
import { pendingFields } from "../releases/pending.js";
import { movedOut } from "../slots/moved.js";
import { instanceBody } from "../routine.js";
import { changesLoans, contentType, loopParameter, readsLoans, valueType, whichType } from "./typing.js";

// The fields in the order of the program.
function fields(link: mut<Link>, type: TypeId, notes: mut<IdList<Deprecation>>): IdList<StructField> {
    const count = fieldRun(link.program, type).count;
    let rows = new IdList<StructField>();
    link.inside = true;
    for (let position: uint32 = 0; position < count; position += 1) {
        const plan = link.program.packed(type);
        const logical = plan === null ? position : plan.at(position).logical;
        const field: Field = fieldAt(link.program, type, logical);
        const form = storage(link, type, logical) ?? contentType(link, field.type, field.content);
        rows.append(link.tree.fields.add(new StructField(fieldName(link.program, type, field.name), form)));
        const origin = field.origin;
        if (origin === null) {
            continue;
        }
        const old = link.program.attributes.find(origin, attrDeprecated);
        if (old !== null) {
            notes.append(link.tree.notes.add(new Deprecation(position, field.name, link.program.attributes.text(old))));
        }
    }
    link.inside = false;
    return move(rows);
}

// The object as the functions of the program take it, with the wildcards for its loans.
function object(link: mut<Link>, type: TypeId): ExpressionId {
    const self = link.tree.expressions.add(receiver);
    if (!readsLoans(link, type) && !changesLoans(link, type)) {
        return self;
    }
    const form = valueType(link, type);
    return applied(link, runtimePlaceas, form, self);
}

// def release(deinit self) raises Failure: the hook, then the planned fields, the last one first. Mojo releases the others at the end.
function releasing(link: mut<Link>, type: TypeId): Method {
    let endings = new Endings();
    let inputs = new IdList<Parameter>();
    let loop: ExpressionId | null = null;
    if (link.layout.releaseLooped(type)) {
        loop = loopParameter(link, inputs);
    }
    const cleanup = link.program.cleanup(type);
    const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
    if (hook !== null && link.names.reached(hook)) {
        const value = object(link, type);
        const call = hooked(link, hook, value, loop);
        const throws = link.layout.releasing.hookThrows(type);
        endings.add(link, new Evaluate(call, true), throws);
    }
    for (let position = fieldRun(link.program, type).count; position > 0; position -= 1) {
        const field: Field = fieldAt(link.program, type, position - 1);
        const inside = field.type;
        if (!field.content.owned() || !link.layout.releasing.has(inside)) {
            continue;
        }
        const name = fieldName(link.program, type, field.name);
        endField(link, endings, name, inside, loop);
    }
    const statements = endings.finish(link);
    const body = link.tree.block(statements);
    const error = link.layout.releasing.throws(type) ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    return new Method(
        "release",
        conventionEnd,
        null,
        new Routine(parameters, new Outcome(null, error), body, false, null),
    );
}

// def __init__(out self, which: Which[1], …)
function making(link: mut<Link>, program: Program, layout: Layout, id: InstanceId, type: TypeId): Method {
    const number = link.names.constructors.number(id);
    let extra = new IdList<Parameter>();
    if (number !== 0) {
        const binding = link.tree.bindings.add(new Binding("which"));
        const which = whichType(link, number);
        extra.append(link.tree.parameters.add(new Parameter(conventionRead, binding, which)));
    }
    const routine = instanceBody(link, program, layout, id, extra);
    const loans = readsLoans(link, type) || changesLoans(link, type);
    const self: Id<Type> | null = loans ? valueType(link, type) : null;
    return new Method("__init__", conventionMake, self, routine);
}

// def __init__(out self, which: Which[2], var x: Int32, …): every field, for a constant
function filling(link: mut<Link>, type: TypeId, number: uint32): Method {
    const which = link.tree.bindings.add(new Binding("which"));
    const marked = whichType(link, number);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, which, marked)));
    let statements = new IdList<Statement>();
    const count = fieldRun(link.program, type).count;
    const loans = readsLoans(link, type) || changesLoans(link, type);
    const self: Id<Type> | null = loans ? valueType(link, type) : null;
    for (let position: uint32 = 0; position < count; position += 1) {
        const field: Field = fieldAt(link.program, type, position);
        const form = valueType(link, field.type);
        const name = fieldName(link.program, type, field.name);
        const binding = link.tree.bindings.add(new Binding(name));
        inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, binding, form)));
        const place = reference(link.tree, binding);
        const given = movedOut(link, field.type, place);
        const value = packedInput(link, type, position, given);
        const object = link.tree.expressions.add(receiver);
        const target = member(link.tree, object, name);
        statements.append(link.tree.addStatement(new Assign(target, value)));
    }
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(inputs);
    return new Method(
        "__init__",
        conventionMake,
        self,
        new Routine(parameters, new Outcome(null, null), body, false, null),
    );
}

// §36.1. Move every nontrivial field from the consuming receiver, in order.
function unpacking(link: mut<Link>, type: TypeId, name: string): Method {
    const object = link.tree.expressions.add(receiver);
    let members = new IdList<Type>();
    let values = new IdList<Expression>();
    const count = fieldRun(link.program, type).count;
    for (let i: uint32 = 0; i < count; i += 1) {
        const row = fieldAt(link.program, type, i);
        members.append(contentType(link, row.type, row.content));
        const place = member(link.tree, object, fieldName(link.program, type, row.name));
        const stored = storedField(link, type, i, place, row.type);
        if (is<PackedValue>(stored)) {
            values.append(stored.value);
        } else {
            values.append(row.content.owned() ? movedOut(link, row.type, place) : place);
        }
    }
    let result = members.at(0);
    let value = values.at(0);
    if (count > 1) {
        const types = link.tree.types.run(members);
        result = link.tree.types.add(new Type(intrinsicTuple, types));
        const make = typeValue(link.tree, result);
        value = invoke(link.tree, make, values);
    }
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new Return(value)));
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    return new Method(name, conventionEnd, null, new Routine(parameters, new Outcome(result, null), body, false, null));
}

// The struct of a class or a record, with its constructors and its release.
export function writeStruct(link: mut<Link>, program: Program, layout: Layout, type: TypeId): void {
    const binding = link.struct(type);
    // Mojo copies the constants of a module into static memory.
    const copies = link.program.copies(type) || link.layout.bits.has(type) ? copyWritten : copyNever;
    const form = structForm(link, type, copies);
    let notes = new IdList<Deprecation>();
    const rows = fields(link, type, notes);
    let methods = new IdList<Method>();
    for (let next = link.names.constructors.first(type); next !== null; next = link.names.constructors.after(next)) {
        const method = making(link, program, layout, next, type);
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
        const body = instanceBody(link, program, layout, id, new IdList<Parameter>());
        const method = new Method(name, access.mutable() ? conventionChange : conventionRead, null, body);
        methods.append(link.tree.methods.add(method));
    }
    const factory = link.names.report;
    if (factory !== null && program.instance(factory).signature.result.same(type)) {
        const method = reportConstructor(link, factory);
        methods.append(link.tree.methods.add(method));
    }
    const whole = link.names.constructors.whole(type);
    if (whole !== null) {
        const method = filling(link, type, whole);
        methods.append(link.tree.methods.add(method));
    }
    if (link.names.structs.pending.has(type)) {
        const method = pendingFields(link, type);
        methods.append(link.tree.methods.add(method));
    } else if (layout.demand.release(type) && layout.releasing.requiresPlan(type) && layout.steps.at(type) === null) {
        const method = releasing(link, type);
        methods.append(link.tree.methods.add(method));
    }
    const all = link.tree.fields.run(rows);
    const functions = link.tree.methods.run(methods);
    const labels = structLabels(link, type, notes);
    link.item(new StructItem(binding, form, all, functions, labels));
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
