import type { TypeId } from "@types/rows/type-rows";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { libraryShared, libraryWeak } from "@names/declarations/standard";
import type { Program } from "@program/rows/program";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { runtimeUncopied } from "../../runtime/catalog.js";
import { ArrayShape, ObjectShape, ResourceShape, UnionShape } from "../../layout/model/shape.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, FieldValue, ObjectBuild } from "../../tree/expression.js";
import { FunctionItem } from "../../tree/module.js";
import { plainRoutine, Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { Closed } from "../frame/closed.js";
import { writeConstant } from "../values/constant.js";
import { type ExpressionId, integer, invoke, invoke1, member, nothing, reference } from "../frame/expression.js";
import { writeLibrary, writeObject, writeRecord } from "./library.js";
import type { Link } from "../frame/link.js";
import { writeLoad, writeStore } from "./memory.js";
import { retainer } from "../values/shared.js";
import { writeView } from "./table.js";
import { active } from "../values/union.js";
import { writeRelease, writeStep } from "../releases/unwind.js";

// Whether a copy can be the value itself.
export function same(layout: Layout, type: TypeId): boolean {
    if (layout.fixed.fixed(type)) return true;
    const shape = layout.shapes.at(type);
    return is<ResourceShape>(shape) && (shape.library.same(libraryWeak)
        || shape.library.same(libraryShared) && !layout.releasing.has(type));
}

// The function that copies a value which is not its own copy.
function copier(link: mut<Link>, layout: Layout, type: TypeId): ExpressionId {
    const shape = layout.shapes.at(type);
    if (is<ObjectShape>(shape) || is<UnionShape>(shape) || is<ArrayShape>(shape)) {
        const own = link.copy(type);
        return reference(link.tree, own);
    }
    if (!is<ResourceShape>(shape) || !shape.library.same(libraryShared)) throw new Error("The type has no copy");
    return retainer(link, layout, type);
}

// The function that copies a value of the type, or `null` if the copy can be the value itself.
export function copierOf(link: mut<Link>, layout: Layout, type: TypeId): ExpressionId {
    return same(layout, type) ? nothing(link.tree) : copier(link, layout, type);
}

// An independent value, or one more owner of a `Shared`.
export function copied(link: mut<Link>, layout: Layout, type: TypeId, value: ExpressionId): ExpressionId {
    if (same(layout, type)) return value;
    const shape = layout.shapes.at(type);
    if (!is<ArrayShape>(shape)) {
        const callee = copier(link, layout, type);
        return invoke1(link.tree, callee, value);
    }
    if (same(layout, shape.element)) {
        const slice = member(link.tree, value, "slice");
        return invoke(link.tree, slice, new IdList<Expression>());
    }
    const element = copier(link, layout, shape.element);
    const map = member(link.tree, value, "map");
    return invoke1(link.tree, map, element);
}

// A new object with the same fields. A loan in a field stays the same loan.
function copyClass(link: mut<Link>, program: Program, layout: Layout, type: TypeId, shape: ObjectShape, value: ExpressionId): ExpressionId {
    let fields = new IdList<FieldValue>();
    for (let position: uint32 = 0; position < shape.fields.count; position += 1) {
        const field = program.field(program.at(shape.fields, position));
        if (field.content.mutable()) throw new Error("A loan for change has no copy");
        const old = member(link.tree, value, field.name);
        const next = field.content.owned() ? copied(link, layout, field.type, old) : old;
        fields.append(link.tree.fields.add(new FieldValue(field.name, next)));
    }
    const run = link.tree.fields.run(fields);
    return link.tree.expressions.add(new ObjectBuild(run, layout.classes.maker(type) === null ? null : value));
}

function taggedCopy(link: mut<Link>, layout: Layout, arm: TypeId, value: ExpressionId): ExpressionId {
    let fields = new IdList<FieldValue>();
    const tag = integer(link.tree, layout.tags.at(arm));
    fields.append(link.tree.fields.add(new FieldValue("tag", tag)));
    const old = member(link.tree, value, "value");
    const next = copied(link, layout, arm, old);
    fields.append(link.tree.fields.add(new FieldValue("value", next)));
    const run = link.tree.fields.run(fields);
    return link.tree.expressions.add(new ObjectBuild(run, null));
}

// An arm whose value is its own copy needs no test, because the union never changes: a write replaces it.
function copyArm(link: mut<Link>, layout: Layout, union: TypeId, arm: TypeId, value: ExpressionId): Id<Statement> {
    const test = active(link.tree, layout, union, value, arm);
    const next = layout.shapes.tagged(union) ? taggedCopy(link, layout, arm, value) : copied(link, layout, arm, value);
    let yes = new IdList<Statement>();
    yes.append(link.tree.addStatement(new Return(next)));
    const block = link.tree.block(yes);
    return link.tree.addStatement(new If(test, block, null));
}

// The program copies a union with such an arm only where a test has excluded it.
function refuseArm(link: mut<Link>, layout: Layout, union: TypeId, arm: TypeId, value: ExpressionId): Id<Statement> {
    const test = active(link.tree, layout, union, value, arm);
    const stop = link.invoke(runtimeUncopied, new IdList<Expression>());
    let yes = new IdList<Statement>();
    yes.append(link.tree.addStatement(new Evaluate(stop)));
    const block = link.tree.block(yes);
    return link.tree.addStatement(new If(test, block, null));
}

function writeCopy(link: mut<Link>, program: Program, layout: Layout, type: TypeId): void {
    const input = link.tree.bindings.add(new Binding("value"));
    const value = reference(link.tree, input);
    const shape = layout.shapes.at(type);
    let statements = new IdList<Statement>();
    let result = value;
    if (is<ObjectShape>(shape)) result = copyClass(link, program, layout, type, shape, value);
    else if (is<ArrayShape>(shape)) result = copied(link, layout, type, value);
    else if (is<UnionShape>(shape)) {
        for (let position: uint32 = 0; position < shape.count; position += 1) {
            const arm = program.types.alternative(type, position);
            if (!program.copies(arm)) statements.append(refuseArm(link, layout, type, arm, value));
            else if (!same(layout, arm)) statements.append(copyArm(link, layout, type, arm, value));
        }
    }
    statements.append(link.tree.addStatement(new Return(result)));
    const body = link.tree.block(statements);
    let inputs = new IdList<Binding>();
    inputs.append(input);
    const parameters = link.tree.bindings.run(inputs);
    const binding = link.copy(type);
    link.item(new FunctionItem(binding, plainRoutine, new Routine(parameters, body)));
}

// Writes everything that the module asked for: functions for a type or of a library, constructors of interface values and constants. One can ask for another.
function writeNext(link: mut<Link>, program: Program, layout: Layout): boolean {
    const copy = link.nextCopy();
    if (copy !== null) writeCopy(link, program, layout, copy);
    const release = link.nextRelease();
    if (release !== null) writeRelease(link, new Closed(program, layout), release);
    const step = link.nextStep();
    if (step !== null) writeStep(link, new Closed(program, layout), step);
    const external = link.nextExternal();
    if (external !== null) writeLibrary(link, new Closed(program, layout), external);
    const object = link.nextObject();
    if (object !== null) writeObject(link, new Closed(program, layout), object);
    const given = link.nextRecord(false);
    if (given !== null) writeRecord(link, new Closed(program, layout), given, false);
    const received = link.nextRecord(true);
    if (received !== null) writeRecord(link, new Closed(program, layout), received, true);
    const view = link.nextView();
    if (view !== null) writeView(link, program, layout, view);
    const load = link.nextLoad();
    if (load !== null) writeLoad(link, program, layout, load);
    const store = link.nextStore();
    if (store !== null) writeStore(link, program, layout, store);
    const constant = link.nextValue();
    if (constant !== null) writeConstant(link, program, layout, constant);
    return copy !== null || release !== null || step !== null || external !== null || object !== null || given !== null || received !== null || view !== null
        || load !== null || store !== null || constant !== null;
}

export function writeHelpers(link: mut<Link>, program: Program, layout: Layout): void {
    while (writeNext(link, program, layout)) {}
}
