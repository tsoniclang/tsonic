import {
    routineType,
    arrowArguments,
    bindRoutine,
    endPredicates,
    traitBounds,
    predicateArgument,
} from "./types/generic.js";
import { type SourceSite, Refusal } from "@program/targets/refusal";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import type { ClosureKey, InstanceKey, InstanceId } from "@core/storage/key";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import {
    AsyncSequence,
    Executor,
    SequenceBody,
    Task,
    type SelectedBody,
    type Signature,
} from "@program/targets/control/bodies";
import type { ResultBinding } from "@types/rows/origins";
import { Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import type { Frame } from "./frame/frame.js";
import { callerLoan, type Source } from "./frame/source.js";
import { lentType, namesOf, parameter, readType, Forms } from "./types/typing.js";
import { caller, callerParameter } from "../layout/driver.js";
import { environmentName } from "../layout/environment.js";
import { aggregate, type Layout } from "../layout/layout.js";
import { Lending } from "../layout/origins.js";
import type { Run } from "../tree/run.js";
import { concat } from "../platform/format.js";
import { internal } from "../selection/diagnostic.js";
import { closureName } from "../selection/names.js";
import type { Block } from "../tree/block.js";
import { Routine, type Effects, type RoutineName } from "../tree/routine.js";
import { Parameter, Type } from "../tree/type.js";
import { routineSubject } from "@program/targets/parameters/subject";
import type { Bounds } from "../layout/bounds.js";
import type { Tree } from "../tree/tree.js";
import { numericRule } from "./values/number.js";
import { questionBounds } from "./types/questions.js";
import { joinBounds } from "./types/joins.js";
import { contexts, evaluationBounds } from "./types/evaluations.js";

export function needsFrame(body: SelectedBody): boolean {
    return is<SequenceBody | AsyncSequence>(body.form) || (is<Task>(body.form) && body.canSuspend);
}

function implicitInputs(
    frame: mut<Frame>,
    page: Source,
    inputs: mut<IdList<Parameter>>,
    held: boolean,
): boolean | null {
    const signature: borrow<Signature> = page.body.signature;
    const id = page.body.id;
    let hasExecutor = false;
    for (let i: uint32 = 0; i < rowCount(signature.implicit); i += 1) {
        const input = rowAt(signature.implicit, i);
        if (is<Executor>(input.purpose)) {
            hasExecutor = true;
            const projected =
                is<Id<InstanceKey>>(id) && !held
                    ? contexts(frame.tree, new Forms(page.program, page.layout), id, false)
                    : null;
            if (projected !== null) {
                const name = caller(frame.tree);
                inputs.append(frame.tree.parameters.add(new Parameter(name, projected)));
                continue;
            }
            const key = callerParameter(frame.tree, page.layout.executorPath(), inputs, held);
            if (key === null) {
                return null;
            }
        }
    }
    return hasExecutor;
}

export function sealRoutine(frame: mut<Frame>, page: Source, block: Block, effects: Effects): Routine | Refusal {
    const body: borrow<SelectedBody> = page.body;
    const id = body.id;
    const signature: borrow<Signature> = body.signature;
    const result = signature.result;
    const outputType = is<Task>(body.form) ? page.program.types.argument(result.type, 0) : result.type;
    const storage = loanShape(page, outputType, page.resultStorage(outputType));
    const origins = page.program.types.binding(result.origins);
    const optional = is<Id<InstanceKey>>(id) && page.layout.optionalReference(id);
    const bound =
        (result.mode.owned() && page.layout.lifetime(storage)) ||
        (origins.count() !== 0 &&
            (optional ||
                page.wholeResult() ||
                page.layout.pointer(outputType, result.mode) ||
                page.layout.lifetime(storage) ||
                (result.mode.read() && page.layout.viewAddress(outputType))));
    const bare = routineType(frame.tree, page, outputType, result.mode, page.wholeResult());
    if (bare === null) {
        return internal("selected result representation", body.definition.site);
    }
    const lending = bodyLending(page, signature, storage, origins);
    let native = bare;
    const inner = native.inner;
    if (optional && inner !== null && frame.tree.types.at(inner).name !== "&") {
        const address = frame.tree.types.add(new Type("&", inner, null, null));
        native = new Type("Option", address, null, null);
    }
    const output = bound ? lentType(frame.tree, native, lending, lending.result()) : native;
    let inputs = new IdList<Parameter>();
    const scoped = is<Id<ClosureKey>>(id) && lendsToJobs(page, signature, id);
    if (is<Id<ClosureKey>>(id) && rowCount(signature.captures) > 0) {
        const captures = concat("crate::tsonic_types::", environmentName(id));
        const environment = new Type(scoped ? concat(captures, "<'env>") : captures, null, null, null);
        const closure = page.program.closure(id);
        const exclusive = page.layout.environments.mutates(id);
        const mode =
            page.program.callableOnce(closure.type) &&
            page.layout.environments.transfers.lookup(id.position, 0) === null
                ? environment
                : new Type(exclusive ? "&mut" : "&", frame.tree.types.add(environment), null, null);
        const owner = frame.environment;
        if (owner === null) {
            return internal("closure receiver", body.definition.site);
        }
        inputs.append(frame.tree.parameters.add(new Parameter(owner, mode)));
    }
    const receiver = signature.receiver;
    let ownerNames: uint32 | null = null;
    const associated = is<Id<InstanceKey>>(id) ? page.layout.routines.at(id).owner : null;
    if (receiver !== null) {
        const type = lentInput(frame, page, receiver, bound ? lending : null, 0);
        const name = frame.name(receiver);
        if (is<Id<InstanceKey>>(id) && page.layout.routines.at(id).method) {
            frame.tree.markReceiver(name);
        }
        inputs.append(frame.tree.parameters.add(new Parameter(name, type)));
        const own = lending.input(0);
        // With one name for its address too, the receiver would stay lent for as long as its content lives.
        const apart = own.address === 0 || lending.count() > 1;
        if (bound && apart && (own.content === null || own.content !== 0)) {
            ownerNames = namesOf(frame.tree, lending, own);
        }
    }
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        const index = receiver === null ? i : i + 1;
        const id = rowAt(signature.parameters, i);
        let type = lentInput(frame, page, id, bound ? lending : null, index);
        const group = type.inner;
        if (scoped && i === 0 && group !== null) {
            const region = concat(frame.tree.types.at(group).name, "<'scope, '_>");
            type = new Type("&", frame.tree.types.add(new Type(region, null, null, null)), null, null);
        }
        const name = frame.name(id);
        inputs.append(frame.tree.parameters.add(new Parameter(name, type)));
    }
    const hasExecutor = implicitInputs(frame, page, inputs, effects.waits && !effects.yields);
    if (hasExecutor === null) {
        return internal("selected executor parameter", body.definition.site);
    }
    const name: RoutineName | string = is<Id<InstanceKey>>(id) ? page.layout.routines.at(id) : closureName(id);
    let item = new Routine(name, frame.tree.parameters.run(inputs), output, block, effects);
    if (is<Id<InstanceKey>>(id)) {
        bindRoutine(frame.tree, page, item, id);
        if (page.layout.families.generic(id)) {
            item.predicates = predicates(frame.tree, page, id, item.result.declared);
        }
        item.leading = sourceNotes(frame, page, page.body.definition.site, false, true);
        item.trailing = sourceNotes(frame, page, page.body.definition.site, true, true);
    } else {
        item.parameters = arrowArguments(frame.tree, page, true);
        if (item.parameters !== null) {
            const owner = page.program.closure(id).owner;
            item.predicates = predicates(frame.tree, page, owner, item.result.declared);
        }
    }
    item.outlives = scoped;
    item.prefix = frame.prefix;
    item.prefixExits = frame.prefixExits;
    const form = page.body.form;
    item.ready = is<Task>(form) && !page.body.canSuspend && callerLoan(page.program, page.layout, page.body);
    if (is<Id<InstanceKey>>(id) && associated !== null) {
        frame.tree.usage.name(concat("crate::", associated));
        const owner = page.program.instance(id).application.owner;
        item.ownerLifetimes = owner === null ? 0 : page.layout.lifetimeCount(owner);
        item.ownerNames = item.ownerLifetimes === 0 ? null : ownerNames;
    }
    item.hasExecutor = hasExecutor;
    return item;
}

// The body of a scope can lend a captured place to a job, so its captured loans outlive the region of the group.
function lendsToJobs(page: Source, signature: Signature, id: Id<ClosureKey>): boolean {
    if (rowCount(signature.parameters) === 0) {
        return false;
    }
    const layout: borrow<Layout> = page.layout;
    const first = page.body.binding(rowAt(signature.parameters, 0)).type;
    return (
        layout.environments.group(first) &&
        layout.environments.lifetime(layout.selection.facts.bodies.closure(id), true)
    );
}

function lentInput(frame: mut<Frame>, page: Source, id: BindingRef, lending: Lending | null, index: uint32): Type {
    let type = frame.type(page, id);
    type.permanent =
        !page.body.binding(id).mode.read() && page.layout.selection.independentInput(page.body.number, index);
    return lending === null ? type : lentType(frame.tree, type, lending, lending.input(index));
}

function loanShape(page: Source, type: TypeId, storage: TypeId): TypeId {
    return is<Variable>(page.program.types.at(aggregate(page.program, type)).shape) ? type : storage;
}

function inputShape(page: Source, id: BindingRef): TypeId {
    return loanShape(page, page.body.binding(id).type, page.bindingStorage(id));
}

function bodyLending(page: Source, signature: Signature, result: TypeId, origins: ResultBinding): Lending {
    let inputs = new IdList<TypeRow>();
    const receiver = signature.receiver;
    if (receiver !== null) {
        inputs.append(inputShape(page, receiver));
    }
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        inputs.append(inputShape(page, rowAt(signature.parameters, i)));
    }
    return new Lending(page.layout, result, origins, inputs, receiver !== null);
}

export function sourceNotes(
    frame: mut<Frame>,
    page: Source,
    site: SourceSite,
    trailing: boolean,
    docs: boolean,
): Run<string> | null {
    const group = page.program.comments(site);
    let lines = new IdList<string>();
    for (let i: uint32 = 0; i < rowCount(group.items); i += 1) {
        const note = rowAt(group.items, i);
        if (note.trailing === trailing) {
            const prefix = docs && note.doc && !trailing ? "/// " : "// ";
            for (let j: uint32 = 0; j < rowCount(note.lines); j += 1) {
                const text = rowAt(note.lines, j);
                lines.append(frame.tree.comments.add(concat(prefix, text)));
            }
        }
    }
    return lines.count() === 0 ? null : frame.tree.comments.run(lines);
}

function readPredicates(tree: mut<Tree>, page: Source, id: InstanceId, rows: mut<IdList<Type>>): void {
    const bounds: borrow<Bounds> = page.layout.families.bounds;
    const subject = routineSubject(page.program, page.layout.selection, id);
    for (let i: uint32 = 0; i < subject.count; i += 1) {
        const view = readType(bounds, id, i);
        if (view === null) {
            continue;
        }
        const owner = parameter(i).name;
        const receiver = subject.owner;
        const held = receiver !== null && page.layout.families.readSlot(receiver, i) !== null;
        if (bounds.addsRead(id, i) && (!held || bounds.copyBound(id, i) !== null)) {
            let binder = parameter(i);
            let traits = new IdList<Type>();
            const bound = concat("std::borrow::Borrow<", concat(view.name, ">"));
            traits.append(tree.types.add(new Type(bound, null, null, null)));
            binder.bounds = tree.types.run(traits);
            rows.append(tree.types.add(binder));
        }
        if (bounds.copyBound(id, i) !== null) {
            let copied = view;
            let traits = new IdList<Type>();
            const bound = concat("ToOwned<Owned = ", concat(owner, ">"));
            traits.append(tree.types.add(new Type(bound, null, null, null)));
            copied.bounds = tree.types.run(traits);
            rows.append(tree.types.add(copied));
        }
    }
}

function scalarPredicates(tree: mut<Tree>, forms: Forms, id: InstanceId, rows: mut<IdList<Type>>): void {
    const bounds: borrow<Bounds> = forms.layout.families.bounds;
    const start = rows.count();
    for (let i: uint32 = 0; i < rowCount(bounds.scalars); i += 1) {
        const item = rowAt(bounds.scalars, i);
        if (!item.routine.same(id)) {
            continue;
        }
        let subject = predicateArgument(tree, forms, item.left);
        const other = item.right;
        const right = other === null ? null : predicateArgument(tree, forms, other).name;
        const op = item.operation;
        const name =
            op === null ? "tsonic_runtime::number::Literal" : numericRule(op.operation, subject.name, right).bound;
        if (name === null) {
            continue;
        }
        const slot = item.left.slot;
        if (slot !== null && (name === "PartialEq" || name === "PartialOrd")) {
            const read = readType(bounds, id, slot);
            if (read !== null) {
                subject = read;
            }
        }
        let seen = false;
        for (let j = start; j < rows.count(); j += 1) {
            const prior = tree.types.at(rows.at(j));
            const predicates = prior.bounds;
            if (
                prior.name === subject.name &&
                predicates !== null &&
                tree.types.at(tree.types.item(predicates, 0)).name === name
            ) {
                seen = true;
                break;
            }
        }
        if (!seen) {
            let names = new IdList<Type>();
            names.append(tree.types.add(new Type(name, null, null, null)));
            subject.bounds = tree.types.run(names);
            rows.append(tree.types.add(subject));
        }
    }
}

function predicates(tree: mut<Tree>, page: Source, id: InstanceId, start: uint32): Run<Type> | null {
    let rows = new IdList<Type>();
    const forms = new Forms(page.program, page.layout);
    traitBounds(tree, forms, id, start, rows);
    endPredicates(tree, page, id, rows);
    readPredicates(tree, page, id, rows);
    scalarPredicates(tree, forms, id, rows);
    evaluationBounds(tree, page, id, rows);
    joinBounds(tree, forms, id, rows);
    questionBounds(tree, forms, id, rows);
    return rows.count() === 0 ? null : tree.types.run(rows);
}
