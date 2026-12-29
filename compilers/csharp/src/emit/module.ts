import { optionalName, selectNullable } from "./slots/nullable.js";
import { ordinary } from "./slots/forms.js";
import { workerTargets } from "./slots/jobs.js";
import { localClosures } from "./slots/local-closure.js";
import { Cleanup } from "@core/storage/layout";
import { Assign, ReleaseValue } from "../tree/statement.js";
import { Environment, Invoke, View } from "../tree/expression.js";
import { className } from "../layout/platform.js";
import { SlotAccess } from "@program/reads/slot-access";
import { rowAt, rowCount } from "@platform/list";
import { consumers } from "./control/iteration.js";
import { places } from "./slots/places.js";
import { internal } from "../selection/diagnostic.js";
import type { Adapter } from "../tree/binding.js";
import { lendReads } from "./slots/lending.js";
import { kindVoid, kindNever } from "@types/domains/domains";
import { Type } from "../tree/type.js";
import { selectReady } from "./control/ready.js";
import { plainType } from "../layout/shape.js";
import { directIterator, frameSlots, legalIterator, nativeMoves } from "./control/suspend.js";
import { stepped } from "./releases/stepped.js";
import { constants, lentConstants } from "./values/constant.js";
import { resultType } from "../layout/loan.js";
import { Alternatives } from "../layout/view.js";
import { dispatch } from "./types/dispatch.js";
import { rootScope } from "@core/storage/marks";
import { releaseIssue } from "./releases/release.js";
import { Plan } from "./slots/plan.js";
import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import type { BodyList } from "@program/rows/body-list";
import { type Closure, Instance } from "@core/bodies/function";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { type Slot, isResult } from "@core/storage/slot";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Selection } from "@program/targets/selection/selection";
import type { Layout } from "../layout/layout.js";
import { Routine } from "../tree/routine.js";
import { Tree } from "../tree/tree.js";

import { ListInputs, variable } from "./slots/variable.js";
import { scope } from "./body.js";

function reserve(
    program: Program,
    method: uint32,
    layout: mut<Layout>,
    instance: Instance | Closure,
): Routine | Refusal {
    const at = siteOf(program, instance.origin);
    let result = layout.select(program, instance.signature.result);
    if (result === null) {
        return internal("method result", at);
    }
    result = resultType(result, instance.signature.content.read(), instance.signature.content.owned(), false);
    let routine = new Routine(method, result);
    if (is<Instance>(instance) && !instance.name.isEmpty()) {
        routine.authored = className(instance.name);
    }
    routine.sourceModule = program.site(instance.origin).module.position;
    if (instance.form.yields) {
        if (result.item === "") {
            return internal("sequence item", at);
        }
        routine.outcome = new Type("global::Tsonic.Runtime.Unit");
    } else if (instance.form.waits) {
        if (result.runner === "") {
            return internal("async result", at);
        }
        const payload = program.types.argument(instance.signature.result, 0);
        const kind = program.types.kind(payload);
        const inner =
            kind.same(kindVoid) || kind.same(kindNever)
                ? new Type("global::Tsonic.Runtime.Unit")
                : layout.select(program, payload);
        if (inner === null) {
            return internal("task payload", at);
        }
        routine.outcome = inner;
    }
    const body: borrow<Body> = instance.code.body;
    const origins = program.types.binding(instance.signature.origins);
    const lists = new ListInputs(layout.shapes, method, body);
    const receiver = instance.form.receiver;
    if (receiver !== null && !isResult(body.slot(receiver))) {
        return internal("constructor receiver storage", at);
    }
    for (let i: uint32 = 0; i < body.slotCount(); i += 1) {
        const slot = body.slot(new Id<Slot>(i));
        const type = program.types.kind(slot.type).same(kindNever)
            ? new Type("byte")
            : layout.select(program, slot.type);
        if (type === null || type.keyword === "void") {
            const name = slot.name;
            return internal(
                "slot requiring a different representation",
                name === null ? at : siteOf(program, name.origin),
            );
        }
        const source = slot.name;
        if (source !== null && source.text !== null && !source.text.isEmpty()) {
            routine.sourceNames.set(i, className(source.text));
        }
        const actual = lists.select(layout.shapes, new Id<Slot>(i), slot, type);
        let place = variable(slot, actual, origins, instance.signature.receiver);
        if (actual.union && place.mode === "") {
            place.optional = optionalName(layout.shapes, slot.type);
        }
        routine.slots.push(place);
    }
    for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
        routine.inputs.push(body.at<Slot>(body.inputs, i).position);
    }
    for (let i: uint32 = 0; i < body.captures.count; i += 1) {
        const slot = body.at<Slot>(body.captures, i).position;
        routine.captures.push(slot);
        routine.slots[slot].captured = true;
    }
    if (is<Instance>(instance) && routine.outcome === null && !instance.name.isEmpty()) {
        const first =
            receiver !== null
                ? receiver
                : instance.signature.receiver && body.inputs.count !== 0
                  ? body.at<Slot>(body.inputs, 0)
                  : null;
        if (first !== null && program.classLayout(body.slot(first).type) !== null) {
            const cleanup = program.cleanup(body.slot(first).type);
            const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
            if (hook === null || hook.position !== method) {
                routine.receiver = first.position;
                routine.constructs = receiver !== null;
            }
        }
    }
    return move(routine);
}

function instanceBody(
    program: Program,
    layout: Layout,
    instance: Instance | Closure,
    choices: Alternatives,
    routine: mut<Routine>,
): Refusal | null {
    const at = siteOf(program, instance.origin);
    const body: borrow<Body> = instance.code.body;
    const plan = new Plan(program, instance.code, layout, choices, routine);
    lendReads(plan, routine);
    const missing = releaseIssue(plan);
    if (missing !== null) {
        return internal(missing, at);
    }
    const refused = scope(plan, rootScope(), body.root, routine);
    if (refused !== null) {
        return refused;
    }
    const access = new SlotAccess(plan.code);
    places(access, routine);
    if (instance.form.yields) {
        frameSlots(plan.shapes, instance.code, routine);
        if (instance.form.waits) {
            const item = plainType(program.types.kind(program.types.argument(instance.signature.result, 0)));
            if (item !== null && item.scalar) {
                nativeMoves(routine);
            }
        } else {
            routine.iterator = legalIterator(routine);
        }
        routine.directIterator = !routine.asyncIterator && directIterator(routine);
    }
    return null;
}

export function reserveModule(program: Program, selected: Selection, layout: mut<Layout>): Tree | Refusal {
    let tree = new Tree();
    const bodies: borrow<BodyList> = selected.bodies;
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const need = rowAt(selected.demand, i);
        if (need.reason !== "Code") {
            continue;
        }
        const id = need.subject;
        if (!is<Id<InstanceKey>>(id) && !is<Id<ClosureKey>>(id)) {
            throw new Error("Code needs a body");
        }
        const method = is<Id<InstanceKey>>(id) ? bodies.instance(id) : bodies.closure(id);
        const row =
            method < bodies.instances
                ? reserve(program, method, layout, program.instance(new Id<InstanceKey>(method)))
                : reserve(program, method, layout, program.closure(new Id<ClosureKey>(method - bodies.instances)));
        if (is<Refusal>(row)) {
            return row;
        }
        tree.methods.push(move(row));
    }
    const badData = constants(program, selected, layout, tree);
    if (badData !== null) {
        return badData;
    }
    return move(tree);
}

function missingReceiver(choices: Alternatives, row: Adapter): boolean {
    for (const input of row.inputs) {
        const id = input.callback;
        if (input.conversion === "Method" && id !== null && !choices.available(id)) {
            return true;
        }
    }
    return false;
}

export function emitModule(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    tree: mut<Tree>,
): Refusal | null {
    let choices = new Alternatives(program, selected);
    const jobs = workerTargets(program, selected, tree, choices);
    if (jobs !== null) {
        return jobs;
    }
    for (let i: uint32 = 0; i < tree.adapters.len(); i += 1) {
        if (missingReceiver(choices, tree.adapters[i])) {
            tree.adapters[i].impossible = true;
        }
    }
    const bodies: borrow<BodyList> = selected.bodies;
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const method = tree.methods[i].method;
        const issue =
            method < bodies.instances
                ? instanceBody(program, layout, program.instance(new Id<InstanceKey>(method)), choices, tree.methods[i])
                : instanceBody(
                      program,
                      layout,
                      program.closure(new Id<ClosureKey>(method - bodies.instances)),
                      choices,
                      tree.methods[i],
                  );
        if (issue !== null) {
            return issue;
        }
    }
    const data = lentConstants(program, layout, tree);
    if (data !== null) {
        return data;
    }
    localClosures(tree, choices);
    const missing = dispatch(program, layout, choices, tree);
    if (missing !== null) {
        return missing;
    }
    stepped(program, layout, tree, choices.consuming);
    consumers(tree);
    selectReady(layout.shapes, tree);
    const separate = entries(selected, tree);
    selectNullable(tree, separate);
    return null;
}

// A CLR value receiver is the checked place itself. A retained
// descriptor, an entry in a dispatch table or a handoff with an
// observable end keeps its explicit receiver calling convention.
function instanceEntry(row: Routine, id: uint32): boolean {
    const input = row.slots[id];
    if (
        row.symbol !== null ||
        row.captures.len() !== 0 ||
        row.kept.contains(id) ||
        input.type.indirect ||
        (input.type.storage() && (row.constructs || input.mode.isEmpty())) ||
        row.result.address ||
        (row.constructs && row.result.storage()) ||
        row.outcome !== null ||
        row.cells.len() !== 0
    ) {
        return false;
    }
    if (!row.constructs && input.mode.isEmpty()) {
        return false;
    }
    for (const item of row.nodes) {
        if (is<ReleaseValue>(item) && item.group !== null && !item.binding) {
            return false;
        }
        if (!is<Assign>(item)) {
            continue;
        }
        if (is<Environment | View>(item.value)) {
            return false;
        }
        if (is<Invoke>(item.value) && (!item.value.direct || item.value.native || item.value.slot !== null)) {
            return false;
        }
    }
    return true;
}

function entries(selected: Selection, tree: Tree): Set<uint32> {
    let separate = new Set<uint32>();
    for (let i: uint32 = 0; i < rowCount(selected.entries); i += 1) {
        separate.insert(selected.bodies.instance(rowAt(selected.entries, i).instance));
    }
    for (const table of tree.dispatches) {
        for (const id of table.targets) {
            separate.insert(id);
        }
    }
    return move(separate);
}

// CLR signatures do not include the return type, readonly receiver or
// erased type arguments. A ref and an in input also occupy the same slot.
function memberKey(row: Routine, receiver: uint32): string {
    let inputs: string[] = [];
    if (!row.executor.isEmpty()) {
        inputs.push(row.executor);
    }
    for (const slot of row.inputs) {
        if (slot === receiver) {
            continue;
        }
        const variable = row.slots[slot];
        const name = variable.type.keyword;
        inputs.push(variable.mode.isEmpty() ? name : row.kept.contains(slot) ? `Loan<${name}>` : `&${name}`);
    }
    const member = row.constructs ? ".ctor" : row.authored;
    return `${row.slots[receiver].type.keyword}.${member}(${inputs.join(",")})`;
}

export function selectMembers(selected: Selection, tree: mut<Tree>, main: uint32 | null): void {
    const separate = entries(selected, tree);
    ordinary(tree, separate, main);
    let members = new Set<string>();
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const id = tree.methods[i].receiver;
        if (id === null) {
            continue;
        }
        if (
            separate.contains(tree.methods[i].method) ||
            !instanceEntry(tree.methods[i], id) ||
            !members.insert(memberKey(tree.methods[i], id))
        ) {
            tree.methods[i].receiver = null;
            tree.methods[i].constructs = false;
        }
    }
}
