import { arrowForm } from "../types/callable.js";
import type { CallableForm } from "../../tree/callable.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Routines } from "../../layout/generic/routines.js";
import type { Representatives } from "@program/targets/definitions";
import { type Suggestion, valueRole } from "@program/targets/selection/suggestions";
import { comments } from "../comments.js";
import {
    type SelectedBody,
    type Binding,
    type Storage,
    SequenceBody,
    AsyncSequence,
    type Signature,
    Ordinary,
    ConstructorBody,
    Task,
    type Invocation,
    Host,
} from "@program/targets/control/bodies";
import { BindingRef } from "@core/bodies/structure";
import type { Layout } from "../../layout/layout.js";
import { Type } from "../../tree/type.js";
import {
    retainedLoan,
    storedInput,
    copiedInput,
    unionInput,
    optionalLoan,
    unionLoan,
    lendsOptional,
    bindingLoan,
} from "../../layout/loan.js";
import type { Shapes } from "../../layout/size.js";
import type { Scopes } from "../../layout/scopes.js";
import { bindingType, hasEnd } from "../types/declared.js";
import { kindList, kindNever } from "@types/domains/domains";
import { type List, createList, rowCount, rowAt, appendRow } from "@platform/list";
import type { Refusal } from "@program/targets/refusal";
import { type Routine, Variable } from "../../tree/routine.js";
import type { Program } from "@program/rows/program";
import { internal } from "../../selection/diagnostic.js";
import { distinct } from "../../tree/item.js";
import { localSpelling, valueName } from "../../layout/platform.js";
import type { PassingMode } from "@types/rows/type-rows";
import { type StatementKind, Declare } from "@core/bodies/statements";
import { type Use, type Suspension, type ItemDelivery, Lend } from "@program/targets/control/events";
import { type ExpressionKind, FunctionValue, Read } from "@core/bodies/expressions";
import { Id } from "@base/identity/id";
import type { ClosureKey } from "@core/storage/key";
import type { Selection } from "@program/targets/publication/select";

export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    return body.binding(id);
}

export function listHome(layout: Layout, binding: Binding, type: Type): Type {
    const facts: borrow<Storage> = binding.storage;
    if (
        type.view &&
        !facts.requiresBacking &&
        !retainedLoan(layout.shapes.table.routines.groups, facts) &&
        !facts.escapes &&
        !binding.mode.owned()
    ) {
        return spanType(type, binding.mode.mutable());
    }
    const needs = binding.storage.list;
    const shapes: borrow<Shapes> = layout.shapes;
    if (
        needs === null ||
        binding.storage.requiresBacking ||
        !type.block ||
        !shapes.program.types.kind(binding.type).same(kindList)
    ) {
        return type;
    }
    const item = type.viewItem;
    const grows = needs.lengthChange || needs.capacity || needs.removal;
    if (grows && (needs.readProjection || needs.changeProjection)) {
        return type;
    }
    // A reader ends no element, so one body can take the lists of all its applications as Slice<T>.
    if (needs.readInput && binding.mode.read()) {
        let result = listType(type, `Slice<${item}>`, "slice");
        result.policy = type.policy;
        result.retainedElement = type.retainedElement;
        result.elementEnd = type.elementEnd;
        return result;
    }
    const element = shapes.program.types.argument(binding.type, 0);
    if (
        type.ownsElements() ||
        shapes.table.openLists.contains(needs.group) ||
        shapes.selected.facts.hasDuty(element) ||
        shapes.table.platformEnd.at(element.position) !== 0
    ) {
        return type;
    }
    return grows
        ? listType(type, `global::System.Collections.Generic.List<${item}>`, "list")
        : listType(type, `${item}[]`, "array");
}

function listType(type: Type, name: string, form: string): Type {
    let result = new Type(name);
    result.listForm = form;
    result.viewItem = type.viewItem;
    result.view = form === "slice";
    result.block = !result.view;
    result.include(type);
    return result;
}

function localName(names: Suggestion, position: uint32, style: boolean): string {
    const authored = names.authored(position);
    if (authored !== null) {
        return localSpelling(authored, style);
    }
    const words = names.words(position);
    let name = "";
    for (let i: uint32 = 0; i < rowCount(words); i += 1) {
        const word = rowAt(words, i);
        if (i !== 0) {
            for (const character of word) {
                const code = character.code;
                if (code >= 97 && code <= 122) {
                    name += fromCode(code - 32) ?? "";
                    name += word.slice(word.next(word.start()) ?? word.end(), word.end());
                } else {
                    name += word;
                }
                break;
            }
        } else {
            name = word;
        }
    }
    return valueName(name);
}

export function nameLocal(routine: mut<Routine>, slot: uint32, names: Suggestion | null): void {
    const candidates = names ?? valueRole.names(null);
    const stem = localName(candidates, 0, routine.styleNames);
    let name = stem;
    routine.variables[slot].suggestion = stem;
    routine.variables[slot].fromSource = candidates.authored(0) !== null;
    if (candidates.count() > 1) {
        let alternatives: string[] = [];
        for (let i: uint32 = 1; i < candidates.count(); i += 1) {
            const other = localName(candidates, i, routine.styleNames);
            if (other !== stem) {
                alternatives.push(other);
                if (routine.taken.contains(name)) {
                    name = other;
                }
            }
        }
        routine.alternatives.set(slot, move(alternatives));
    }
    routine.variables[slot].name = distinct(routine.taken.contains(name) ? stem : name, routine.taken);
}

// An input of an arrow and the local that holds a place for it.
export class PlacedInput implements ImplicitlyCopyable {
    readonly formal: uint32;
    readonly home: uint32;

    constructor(formal: uint32, home: uint32) {
        this.formal = formal;
        this.home = home;
    }
}

export class Homes {
    variables: uint32[];
    placed: PlacedInput[];
    singletons: Map<uint32, uint32>;
    functions: Map<uint32, uint32>;
    releases: List<BindingRef>;

    issue: Refusal | null;

    constructor(body: SelectedBody, layout: mut<Layout>, routine: mut<Routine>, scopes: Scopes) {
        this.variables = [];
        this.placed = [];
        this.singletons = new Map<uint32, uint32>();
        this.functions = new Map<uint32, uint32>();
        this.releases = createList<BindingRef>();
        this.issue = null;
        if (is<SequenceBody | AsyncSequence>(body.form)) {
            routine.taken.insert("Produce");
            routine.taken.insert("Interrupted");
            routine.taken.insert("CloseUnopened");
        }
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const id = new BindingRef(body.owner, i);
            const row = body.binding(id);
            const program: borrow<Program> = layout.shapes.program;
            const never = program.types.kind(row.type).same(kindNever);
            if (!never && layout.select(program, row.type) === null) {
                this.issue = internal("binding representation", row.site);
                return;
            }
            const type = never ? new Type("byte") : bindingType(layout.shapes, scopes, body, row);
            let local = bindingSlot(layout, body, id, type);
            const name = row.name;
            if (name !== null && !name.isEmpty()) {
                local.name = distinct(localSpelling(name, routine.styleNames), routine.taken);
            }
            this.variables.push(routine.variables.len());
            routine.variables.push(local);
        }
        if (layout.shapes.table.routines.needsExecutor(layout.shapes.selected, routine.method)) {
            routine.caller = distinct("executor", routine.taken);
        }
        for (let i: uint32 = 0; i < routine.variables.len(); i += 1) {
            if (routine.variables[i].name.isEmpty()) {
                const binding = body.binding(new BindingRef(body.owner, i));
                nameLocal(routine, i, binding.names);
            }
        }
        const signature: borrow<Signature> = body.signature;
        this.nameCaptures(body, layout, routine);
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const id = new BindingRef(body.owner, i);
            const row = body.binding(id);
            const slot = this.local(id);
            if (row.storage.directCallOnly) {
                const local = this.reserveLocal(body, layout, routine, id);
                if (local !== null) {
                    this.functions.set(i, local);
                    continue;
                }
            }
            const type = routine.variables[slot].type;
            layout.requests.runtime.type(type);
            if (
                row.mode.owned() &&
                type.storage() &&
                !type.plainCollection() &&
                hasEnd(layout.shapes, body, row.type, row.declared)
            ) {
                appendRow(this.releases, id);
            }
            if (row.storage.sharedCell && row.mode.owned() && row.declaration !== null) {
                layout.requests.runtime.addresses = true;
                const backing = routine.variables[slot].name;
                routine.variables[slot].backing = backing;
            }
        }
        const form = body.form;
        const receiver = is<ConstructorBody>(form) ? form.receiver : signature.receiver;
        if (receiver !== null) {
            const receiverSlot = this.local(receiver);
            routine.receiver = receiverSlot;
            if (is<ConstructorBody>(form)) {
                routine.variables[receiverSlot].localStorage = false;
            } else {
                installInput(layout, routine, body, receiver, receiverSlot);
                if (is<SequenceBody | AsyncSequence>(form) || (is<Task>(form) && body.canSuspend)) {
                    routine.inputs.push(receiverSlot);
                }
            }
            routine.explicitReceiver = true;
        }
        const arrow = arrowForm(layout, body);
        if (arrow !== null && !layout.shapes.table.routines.needsExecutor(layout.shapes.selected, routine.method)) {
            // The class can have the input for another function of its type.
            routine.caller = distinct("executor", routine.taken);
        }
        for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
            const ref = rowAt(signature.parameters, i);
            const home = this.local(ref);
            installInput(layout, routine, body, ref, home);
            const slot = arrow === null ? home : this.formal(layout, routine, arrow, home);
            routine.inputs.push(slot);
            const notes = comments(layout.shapes.program, body.binding(ref).site);
            if (notes.before.len() !== 0 || notes.after.len() !== 0) {
                routine.inputNotes.set(slot, move(notes));
            }
        }
        // Parameter origins are numbered independently of the receiver.
        const origins = layout.shapes.program.types.binding(signature.result.origins);
        for (let i: uint32 = 0; i < origins.count(); i += 1) {
            const position = origins.at(i).parameter;
            if (position === null) {
                routine.returnsReceiver = true;
                if (receiver !== null) {
                    routine.variables[this.local(receiver)].scoped = false;
                }
            } else {
                const slot = this.local(rowAt(signature.parameters, position));
                routine.variables[slot].scoped = false;
            }
        }
        for (let i: uint32 = 0; i < rowCount(signature.captures); i += 1) {
            const slot = this.local(rowAt(signature.captures, i));
            routine.variables[slot].localStorage = false;
            routine.captures.push(slot);
        }
    }

    private nameCaptures(body: SelectedBody, layout: Layout, routine: mut<Routine>): void {
        const signature: borrow<Signature> = body.signature;
        const lexical: borrow<string[] | null> = layout.locals.get(routine.method);
        if (lexical !== null) {
            routine.lexical = true;
            routine.authored = lexical[0];
            for (let i: uint32 = 0; i < rowCount(signature.captures); i += 1) {
                const slot = this.local(rowAt(signature.captures, i));
                routine.variables[slot].name = lexical[i + 1];
                routine.taken.insert(lexical[i + 1]);
            }
        } else {
            // The inputs of the constructor of its class. A loan is a Loan<T> there.
            for (let i: uint32 = 0; i < rowCount(signature.captures); i += 1) {
                const slot = this.local(rowAt(signature.captures, i));
                if (routine.variables[slot].mode.isEmpty()) {
                    if (!routine.result.refReturn.isEmpty()) {
                        routine.lent.insert(slot);
                    }
                } else {
                    routine.variables[slot].backing = routine.variables[slot].name;
                }
                routine.variables[slot].localStorage = false;
            }
        }
    }

    // The input as the class of the function type declares it. The next one of the routine is this one.
    private formal(
        this: mut<Homes>,
        layout: mut<Layout>,
        routine: mut<Routine>,
        form: CallableForm,
        home: uint32,
    ): uint32 {
        const input = routine.inputs.len();
        const loan = layout.callables.families[form.family].loan(input);
        const mode = layout.callables.families[form.family].mode(input);
        const own = routine.variables[home];
        let type = form.inputs[input].type;
        type.address = loan;
        layout.requests.runtime.type(type);
        if (!own.type.unionLoan && (loan || !own.type.address)) {
            let same = own;
            same.type = type;
            same.mode = mode;
            same.scoped = false;
            routine.variables[home] = same;
            return home;
        }
        let formal = new Variable(type, mode, own.scope);
        formal.name = own.name;
        const slot = routine.variables.len();
        routine.variables.push(formal);
        if (!own.type.unionLoan) {
            type.address = true;
            routine.variables[home].type = type;
        }
        routine.variables[home].name = distinct(own.name + "Loan", routine.taken);
        routine.variables[home].mode = "";
        routine.variables[home].scoped = false;
        layout.requests.runtime.addresses = true;
        this.placed.push(new PlacedInput(slot, home));
        return slot;
    }

    local(id: BindingRef): uint32 {
        return this.variables[id.position];
    }

    rebind(this: mut<Homes>, id: BindingRef, local: uint32): void {
        this.variables[id.position] = local;
    }

    private reserveLocal(body: SelectedBody, layout: mut<Layout>, row: mut<Routine>, id: BindingRef): uint32 | null {
        const at = body.binding(id).declaration;
        if (at === null) {
            return null;
        }
        const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(at).kind;
        if (!is<Declare<Use>>(node)) {
            return null;
        }
        const initial: borrow<Use | null> = node.initial;
        if (initial === null || initial.save !== null) {
            return null;
        }
        const declaration = body.expression(initial.expression);
        const op: borrow<ExpressionKind<Use, Invocation, Suspension>> = declaration.kind;
        if (!is<FunctionValue<Use>>(op) || declaration.kernel !== null) {
            return null;
        }
        const target = op.functionId;
        if (!is<Id<ClosureKey>>(target)) {
            return null;
        }
        const selected: borrow<Selection> = layout.shapes.selected;
        const method = selected.facts.bodies.closure(target);
        const nested = selected.body(method, new Host());
        if (!is<Ordinary>(nested.form) || rowCount(nested.signature.captures) !== rowCount(op.captures)) {
            return null;
        }
        let names: string[] = [row.variables[this.local(id)].name];
        for (let i: uint32 = 0; i < rowCount(op.captures); i += 1) {
            const capture = nested.binding(rowAt(nested.signature.captures, i));
            const groups: borrow<Representatives> = layout.shapes.table.routines.groups;
            if (groups.storedLoan(capture.storage) || groups.interfaceLoan(capture.storage)) {
                return null;
            }
            const name = this.capturedName(body, row, rowAt(op.captures, i));
            if (name === null) {
                return null;
            }
            names.push(name);
        }
        layout.locals.set(method, move(names));
        row.nested.push(method);
        return method;
    }

    private capturedName(body: SelectedBody, row: Routine, use: Use): string | null {
        if (!is<Lend>(use.access) || use.save !== null) {
            return null;
        }
        const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(use.expression).kind;
        if (!is<Read>(node)) {
            return null;
        }
        const root = node.root;
        if (!is<BindingRef>(root)) {
            return null;
        }
        const item = row.variables[this.local(root)];
        if (
            item.type.stackOnly ||
            (item.type.union && use.mode.read()) ||
            !item.mode.isEmpty() ||
            (body.signature.receiver !== null && body.signature.receiver.position === root.position)
        ) {
            return null;
        }
        return item.backing.isEmpty() ? item.name : item.backing + item.type.content();
    }
}

export function retained(homes: Homes): borrow<List<BindingRef>, homes> {
    return homes.releases;
}

export function parameter(type: Type, access: PassingMode, scope: uint32, bits: boolean): Variable {
    if (type.union && access.read()) {
        return new Variable(unionLoan(type), "", scope);
    }
    if (lendsOptional(type) && access.read()) {
        return new Variable(optionalLoan(type), mode(access, type.interior), scope);
    }
    let slot = type;
    slot.writableView = type.view && access.mutable();
    slot.borrowed = access.read() && bindingLoan(type);
    const value = type.view || slot.borrowed || (access.read() && (bits || type.nullable()));
    return new Variable(slot, value ? "" : mode(access, slot.interior), scope);
}

export function mode(content: PassingMode, interior: boolean): string {
    if (content.owned()) {
        return "";
    }
    return content.mutable() || interior ? "ref " : "in ";
}

export function reserveMember(layout: mut<Layout>, row: mut<Routine>, body: SelectedBody): void {
    const routines: borrow<Routines> = layout.shapes.table.routines;
    row.executor = routines.needsExecutor(layout.shapes.selected, row.method) ? layout.executor : "";
    row.optionalExecutor = routines.optionalExecutor(row.method);
    const receiver = row.receiver;
    if (receiver === null) {
        return;
    }
    // The header of a constructor declares its receiver.
    row.variables[receiver].conditional = false;
    const type = row.variables[receiver].type;
    if (type.address && !row.constructs && row.variables[receiver].name === "@this") {
        const self = distinct("self", row.taken);
        row.variables[receiver].name = self;
    }
    const key = memberKey(row, receiver);
    row.explicitReceiver =
        (row.inputs.len() !== 0 && row.inputs[0] === receiver) ||
        type.address ||
        layout.detached.contains(row.method) ||
        (row.constructs && type.separate && key === type.keyword + ".ctor()") ||
        type.scalar ||
        type.view ||
        type.block ||
        type.indirect ||
        type.union ||
        layout.shapes.table.routines.separate(body);
    if (row.explicitReceiver) {
        return;
    }
    const prior = layout.members.get(key);
    if (prior === null) {
        layout.members.set(key, row.method);
    } else {
        row.explicitReceiver = true;
    }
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
        const variable = row.variables[slot];
        const name = variable.type.keyword;
        inputs.push(variable.mode.isEmpty() ? name : `&${name}`);
    }
    const member = row.constructs ? "ctor" : row.authored;
    return `${row.variables[receiver].type.keyword}.${member}(${inputs.join(",")})`;
}

export function bindingSlot(layout: Layout, body: SelectedBody, id: BindingRef, type: Type): Variable {
    const row = body.binding(id);
    const actual = listHome(layout, row, type);
    const whole = actual.union && row.mode.read() && unionInput(layout.shapes, body, id);
    let local = whole
        ? new Variable(actual, "in ", row.scope.position)
        : parameter(
              actual,
              row.mode,
              row.scope.position,
              actual.scalar && !row.storage.addressRequired && !row.storage.escapes,
          );
    local.captured = row.storage.captured;
    local.localStorage = row.mode.owned();
    local.conditional = (row.name === null || row.declaration !== null) && row.mode.owned() && row.storage.conditional;
    return local;
}

function installInput(
    layout: mut<Layout>,
    routine: mut<Routine>,
    body: SelectedBody,
    id: BindingRef,
    slot: uint32,
): void {
    const current = routine.variables[slot];
    if (storedInput(layout.shapes, body, id, current.type)) {
        let storage = current.type;
        storage.address = true;
        let formal = new Variable(storage, "", current.scope);
        formal.name = current.name;
        formal.captured = current.captured;
        routine.variables[slot] = formal;
        layout.requests.runtime.addresses = true;
    } else if (copiedInput(body, id.position) && !current.mode.isEmpty()) {
        let copied = new Variable(current.type, "", current.scope);
        copied.name = current.name;
        copied.captured = current.captured;
        routine.variables[slot] = copied;
    }
    const byReference = !routine.variables[slot].mode.isEmpty();
    routine.variables[slot].scoped = byReference && !routine.result.refReturn.isEmpty();
    routine.variables[slot].localStorage = body.binding(id).mode.owned();
}

export function spanType(type: Type, mutable: boolean): Type {
    const name = mutable ? "Span" : "ReadOnlySpan";
    let range = new Type(`global::System.${name}<${type.viewItem}>`);
    range.view = true;
    range.stackOnly = true;
    range.viewItem = type.viewItem;
    range.writableView = mutable;
    range.include(type);
    return range;
}
