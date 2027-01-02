// The classes of function values: what the functions behind each name ask for, and how a call and an arrow use the form of
// its type.
import { Id } from "@base/identity/id";
import { rowAt, rowCount } from "@platform/list";
import type { ExpressionRef } from "@core/bodies/structure";
import type { ClosureKey, ExternalKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Representatives } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";
import type { TypeRow } from "@types/rows/type-rows";
import type { Routines } from "../../layout/generic/routines.js";
import type { Layout } from "../../layout/layout.js";
import { optionalLoan, storedInput } from "../../layout/loan.js";
import { type Scopes, Written } from "../../layout/scopes.js";
import type { Shapes } from "../../layout/size.js";
import { armType, callableForm } from "../../layout/typing.js";
import type { Alternatives } from "../../layout/view.js";
import { externalExecutor } from "../../selection/runtime/executor.js";
import type { CallableFamily, CallableForm } from "../../tree/callable.js";
import type { Type } from "../../tree/type.js";
import { expressionType, writtenOf } from "./declared.js";

// One function that keeps a place or needs the executor decides it for every class with this name. All of them are known
// before the first body is written.
export function callableFamilies(program: Program, choices: Alternatives, layout: mut<Layout>): void {
    const selected: borrow<Selection> = choices.selected;
    for (const row of choices.functions) {
        const type = new Id<TypeRow>(row.key);
        if (layout.select(program, type) === null) {
            continue;
        }
        const form = callableForm(layout.shapes, null, new Written(null, type, 0));
        for (const supplier of row.value) {
            const method = layout.shapes.table.routines.first(supplier);
            const asked = new Asked(layout, selected, form, method);
            let family: mut<CallableFamily> = layout.callables.families[form.family];
            family.ask(asked.executor);
            family.stored = family.stored || asked.stored;
            for (const input of asked.kept) {
                family.kept.insert(input);
            }
            layout.detached.insert(method);
            if (is<Id<ClosureKey>>(layout.shapes.body(method).id)) {
                layout.arrows.set(method, row.key);
            }
        }
        entered(choices, layout, form, type);
    }
    for (const row of choices.suppliers) {
        const type = new Id<TypeRow>(row.key);
        if (layout.select(program, type) === null) {
            continue;
        }
        const form = callableForm(layout.shapes, null, new Written(null, type, 0));
        for (const supplier of row.value) {
            const needed = externalExecutor(program, selected, new Id<ExternalKey>(supplier));
            layout.callables.families[form.family].ask(needed);
        }
        entered(choices, layout, form, type);
    }
}

// What one function asks of the class of its type.
class Asked {
    readonly executor: boolean;
    // Its result is a loan that it stored before.
    readonly stored: boolean;
    // The changed inputs whose place it keeps.
    readonly kept: uint32[];

    constructor(layout: Layout, selected: Selection, form: CallableForm, method: uint32) {
        const routines: borrow<Routines> = layout.shapes.table.routines;
        const groups: borrow<Representatives> = routines.groups;
        const body = layout.shapes.body(method);
        const result = body.signature.result;
        let kept: uint32[] = [];
        for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
            const id = rowAt(body.signature.parameters, i);
            const own = armType(layout.shapes, body.binding(id).type);
            if (form.inputs[i].form === "ref" && storedInput(layout.shapes, body, id, own)) {
                kept.push(i);
            }
        }
        this.executor = routines.needsExecutor(selected, method);
        this.stored = form.lends() && (groups.storedLoan(result) || groups.interfaceLoan(result));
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
export function arrowForm(layout: Layout, body: SelectedBody): CallableForm | null {
    if (!is<Id<ClosureKey>>(body.id) || layout.locals.containsKey(body.number)) {
        return null;
    }
    const type = layout.arrows.get(body.number);
    return type === null ? null : callableForm(layout.shapes, null, new Written(null, new Id<TypeRow>(type), 0));
}

// The form of the function that a call names, with the parameters of the body around it.
export function calledForm(shapes: Shapes, scopes: Scopes, body: SelectedBody, callee: ExpressionRef): CallableForm {
    const slot = expressionType(shapes, scopes, body, callee);
    const written = writtenOf(slot, body.expression(callee).type);
    return callableForm(shapes, scopes, scopes.resolved(shapes.program, shapes.table.definitions, written));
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
