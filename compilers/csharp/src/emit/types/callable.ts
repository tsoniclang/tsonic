// The classes of function values: what the functions behind each name ask for, and how a call and an arrow use the form of
// its type.
import { Id } from "@base/identity/id";
import { FunctionValue } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { ClosureKey, ExternalKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { PublishedExpression, SelectedBody } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { Selection } from "@program/targets/publication/select";
import type { TypeRow } from "@types/rows/type-rows";
import type { Routines } from "../../layout/generic/routines.js";
import type { Layout } from "../../layout/layout.js";
import { optionalLoan, storedInput } from "../../layout/loan.js";
import { type Scopes, Written } from "../../layout/scopes.js";
import type { Shapes } from "../../layout/size.js";
import { callableForm, closedCallable } from "../../layout/typing.js";
import type { Alternatives } from "../../layout/view.js";
import { externalExecutor } from "../../selection/runtime/executor.js";
import type { CallableFamily, CallableForm } from "../../tree/callable.js";
import type { Type } from "../../tree/type.js";
import { expressionType, localType, writtenOf } from "./declared.js";
import { bodyScopes } from "./signature.js";

// One function that keeps a place or needs the executor decides it for every class with this name. All of them are known
// before the first body is written.
export function callableFamilies(program: Program, choices: Alternatives, layout: mut<Layout>): void {
    const selected: borrow<Selection> = choices.selected;
    for (const row of choices.functions) {
        const type = new Id<TypeRow>(row.key);
        if (layout.select(program, type) === null) {
            continue;
        }
        const form = closedCallable(layout.shapes, type);
        for (const supplier of row.value) {
            const method = layout.shapes.table.routines.first(supplier);
            const asked = new Asked(layout, form, method);
            let family: mut<CallableFamily> = layout.callables.families[form.family];
            family.ask(asked.executor);
            family.stored = family.stored || asked.stored;
            for (const input of asked.kept) {
                family.kept.insert(input);
            }
            layout.detached.insert(method);
        }
        entered(choices, layout, form, type);
    }
    for (const row of choices.suppliers) {
        const type = new Id<TypeRow>(row.key);
        if (layout.select(program, type) === null) {
            continue;
        }
        const form = closedCallable(layout.shapes, type);
        for (const supplier of row.value) {
            const needed = externalExecutor(program, selected, new Id<ExternalKey>(supplier));
            layout.callables.families[form.family].ask(needed);
        }
        entered(choices, layout, form, type);
    }
}

// An arrow has the type that the function around it writes, with the parameters of that function.
export function arrowTypes(layout: mut<Layout>): void {
    const shapes: borrow<Shapes> = layout.shapes;
    const routines: borrow<Routines> = shapes.table.routines;
    for (let i: uint32 = 0; i < routines.count(); i += 1) {
        if (!shapes.selected.facts.index.body(i) || routines.first(i) !== i) {
            continue;
        }
        const body: borrow<SelectedBody> = routines.body(i);
        for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
            const row = body.expression(body.expressionRef(j));
            const operation: borrow<PublishedExpression> = row.kind;
            const arrow = is<FunctionValue<Use>>(operation) ? operation.functionId : null;
            if (is<Id<ClosureKey>>(arrow)) {
                layout.arrows.set(routines.first(shapes.selected.facts.bodies.closure(arrow)), row.type.position);
            }
        }
    }
}

// What one function asks of the class of its type.
class Asked {
    readonly executor: boolean;
    // Its result is a loan that it stored before.
    readonly stored: boolean;
    // The changed inputs whose place it keeps.
    readonly kept: uint32[];

    constructor(layout: Layout, form: CallableForm, method: uint32) {
        const routines: borrow<Routines> = layout.shapes.table.routines;
        const definition = routines.definition(method);
        const body: borrow<SelectedBody> = definition.body;
        let scopes = bodyScopes(layout.shapes, body);
        const result = body.signature.result;
        let kept: uint32[] = [];
        for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
            const id = rowAt(body.signature.parameters, i);
            const own = localType(layout.shapes, scopes, body.binding(id).type);
            if (form.inputs[i].form === "ref" && storedInput(layout.shapes, body, id, own)) {
                kept.push(i);
            }
        }
        this.executor = routines.needsExecutor(method);
        this.stored = form.lends() && (definition.storedLoan(result) || definition.interfaceLoan(result));
        this.kept = move(kept);
    }
}

// A delegate of .NET can stand behind this type too. It needs the executor only for the functions among its inputs.
function entered(choices: Alternatives, layout: mut<Layout>, form: CallableForm, type: Id<TypeRow>): void {
    const called = choices.selected.facts.needsExecutorValue(type);
    if (called) {
        layout.callables.called.insert(type.position);
    }
    if (layout.shapes.program.types.at(type).once()) {
        layout.callables.once.insert(type.position);
    }
    let family: mut<CallableFamily> = layout.callables.families[form.family];
    for (let i: uint32 = 0; i < form.inputs.len(); i += 1) {
        const input = form.inputs[i];
        if (input.form === "in" && input.type.interior) {
            family.interior.insert(i);
        }
    }
    family.changes = family.changes || form.output.interior;
    if (choices.selected.facts.outside.gives(type)) {
        family.ask(called);
    }
}

// The form of an arrow that becomes an object. A local function of C# has the types of its own.
export function arrowForm(layout: Layout, scopes: mut<Scopes>, body: SelectedBody): CallableForm | null {
    if (!is<Id<ClosureKey>>(body.id) || layout.locals.containsKey(body.number)) {
        return null;
    }
    const type = layout.arrows.get(body.number);
    return type === null ? null : callableForm(layout.shapes, scopes, new Written(new Id<TypeRow>(type), 0));
}

// The form of the function that a call names, with the parameters of the body around it.
export function calledForm(
    shapes: Shapes,
    scopes: mut<Scopes>,
    body: SelectedBody,
    callee: ExpressionRef,
): CallableForm {
    const slot = expressionType(shapes, scopes, body, callee);
    const written = writtenOf(slot, body.expression(callee).type);
    return callableForm(shapes, scopes, scopes.resolved(shapes.program, written));
}

// What Invoke returns: a value, a place, or the loan that one of the functions stored.
export function calledResult(form: CallableForm, family: CallableFamily): Type {
    if (!form.lends()) {
        return form.output;
    }
    let type = form.result === "optional" ? optionalLoan(form.output) : form.output;
    type.address = true;
    type.refReturn = family.stored ? "" : form.result === "change" || family.changes ? "ref " : "ref readonly ";
    return type;
}
