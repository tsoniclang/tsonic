import { bodyExecutor, callerParameter } from "../layout/driver.js";
import { localField } from "../layout/class.js";
import { appendRow, createList, rowAt, type List } from "@platform/list";

import { Prefixes } from "./operations/prefix.js";
import { readPassing } from "@types/rows/type-rows";
import { neverFails, type Verified } from "@core/bodies/verified";
import { internal } from "../selection/diagnostic.js";
import type { Instance } from "@core/bodies/function";
import { project } from "@program/targets/control/releases";
import { Element, Field, Optional } from "../tree/expression.js";
import { Outline } from "@program/rows/outline";
import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Fillers } from "@core/bodies/fillers";

import type { Origin } from "@core/storage/origin";
import { pointer } from "../layout/loan.js";
import { lendsInput } from "../layout/origins.js";
import type { CallSignature } from "@core/storage/signature";
import type { BodyId, InstanceKey } from "@core/storage/key";
import { CaptureSlot, InputSlot, isLocal, isLoop, isResult, type Slot } from "@core/storage/slot";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { Forms, contentType, valueRow } from "./types/typing.js";
import type { Layout } from "../layout/layout.js";
import { keptStorage, manualSlots } from "./slots/space.js";
import { Ending } from "./releases/ending.js";
import { ConstructionPlan } from "../selection/constructors.js";
import { closureName, RustNames } from "../selection/names.js";
import { concat, decimal } from "../platform/format.js";
import { Closures } from "./operations/closure.js";
import { environmentName } from "../layout/environment.js";
import { Binding, Member, LocalName } from "../tree/binding.js";
import { Convention, Effects, Routine, RoutineName } from "../tree/routine.js";
import {
    Assign,
    Declare,
    directSequence,
    immediateTask,
    PinnedFrame,
    Storage,
    type Statement,
} from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { Type, Parameter } from "../tree/type.js";
import { attrCname, attrInline } from "@program/rows/attributes";
import { marks, compatible } from "./attributes.js";
import { Writer } from "./body.js";
import { Uses } from "./frame/source.js";
import { Frame } from "./frame/frame.js";

class Source {
    readonly name: string | RoutineName;
    readonly signature: CallSignature;
    readonly origin: Origin;
    readonly code: borrow<Verified, code>;

    readonly captures: string | null;
    consumes: boolean;

    constructor(
        name: string | RoutineName,
        signature: CallSignature,
        origin: Origin,
        code: Verified,
        captures: string | null,
    ) {
        this.consumes = false;
        this.captures = captures;
        this.name = name;
        this.signature = signature;
        this.origin = origin;
        this.code = code;
    }
}

export function routine(tree: mut<Tree>, program: Program, id: BodyId, layout: Layout): Refusal | null {
    if (is<Id<InstanceKey>>(id)) {
        const row: borrow<Instance> = program.instance(id);
        const symbol = program.attributes.find(row.origin, attrCname);
        if (
            symbol !== null &&
            (row.form.waits ||
                row.form.yields ||
                layout.selection.failures.body(layout.selection.bodies.instance(id)) ||
                !compatible(program, row.signature))
        ) {
            return new Refusal(
                "RUST_ATTRIBUTE",
                "Rust cname requires a synchronous, infallible C-compatible signature",
                siteOf(program, symbol.site),
            );
        }
        const source = new Source(layout.routines.at(id), row.signature, row.origin, row.code, null);
        return write(tree, program, source, layout, layout.selection.bodies.instance(id));
    }
    const row = program.closure(id);
    const name = row.code.body.captures.count === 0 ? null : concat("crate::tsonic_types::", environmentName(id));
    let source = new Source(closureName(id), row.signature, row.origin, row.code, name);
    source.consumes = program.callableOnce(row.type);
    return write(tree, program, source, layout, layout.selection.bodies.closure(id));
}

function physicalLocal(tree: mut<Tree>, program: Program, uses: Uses, slot: Slot, index: uint32): Type | null {
    return uses.localFrame(index) === 0 ? null : new Type("_", null, null, null);
}

function spelling(slot: Slot): string | null {
    const name = slot.name;
    if (name === null || !(isLocal(slot) || is<InputSlot>(slot.role))) {
        return null;
    }
    return name.text;
}

function words(body: Body, first: uint32, yields: boolean): RustNames {
    let names = new RustNames();
    names.reserve("", "result");
    names.reserve("", "index");
    names.reserve("", "item");
    names.reserve("", "value");
    names.occupy("", "ts0_executor");
    if (yields) {
        names.occupy("", "items");
        names.occupy("", "opened");
        names.occupy("", "each");
    }
    for (let i: uint32 = 0; i < body.slotCount(); i += 1) {
        const slot = body.slot(new Id<Slot>(i));
        const text = spelling(slot);
        if (text === null) {
            names.occupy("", concat("_v", decimal(first + i)));
        } else {
            names.reserve("", text);
            if (text === "Some" || text === "None" || text === "Ok" || text === "Err" || text === "drop") {
                names.occupy("", text);
            }
        }
    }
    return move(names);
}

class SlotWords {
    private names: RustNames;
    private authored: List<string | null>;

    constructor(body: Body, first: uint32, yields: boolean) {
        this.names = words(body, first, yields);
        this.authored = createList<string | null>();
        for (let i: uint32 = 0; i < body.slotCount(); i += 1) {
            const text = spelling(body.slot(new Id<Slot>(i)));
            const word = text === null ? null : this.names.claim("", text);
            appendRow<string | null>(this.authored, word);
        }
    }

    local(this: mut<SlotWords>, program: Program, slot: Slot, position: uint32, storage: boolean): LocalName | null {
        if (storage) {
            return null;
        }
        const input = is<InputSlot>(slot.role);
        const word = rowAt(this.authored, position);
        if (word !== null) {
            return new LocalName(word, input, true);
        }
        const role = isResult(slot) ? "result" : isLoop(slot) ? "item" : "value";
        return new LocalName(this.names.claim("", role), input, false);
    }
}

function wholeReference(tree: mut<Tree>, forms: Forms, slot: Slot): Type | null {
    const storage = valueRow(tree, forms, slot.type);
    return storage === null ? null : new Type("&", storage, null, null);
}

function write(tree: mut<Tree>, program: Program, instance: Source, layout: Layout, bodyId: uint32): Refusal | null {
    const place = siteOf(program, instance.origin);
    const forms = new Forms(program, layout);
    const form = layout.selection.bodies.form(program, bodyId);
    const result = contentType(
        tree,
        forms,
        form.waits && !form.yields ? program.types.argument(instance.signature.result, 0) : instance.signature.result,
        instance.signature.content,
        program.types.binding(instance.signature.origins).count() !== 0,
    );
    if (result === null) {
        return internal("result representation", place);
    }
    const first = tree.expressions.count();
    const body: borrow<Body> = instance.code.body;
    let statements = new IdList<Statement>();
    let inputs = new IdList<Parameter>();
    const receiver = environmentInput(tree, inputs, instance, layout, bodyId);
    const plan = new ConstructionPlan(instance.code, program, form.receiver);
    if (!declareFields(tree, forms, plan, body, statements)) {
        return internal("constructor field", place);
    }
    const fillers = new Fillers(body);
    const uses = new Uses(fillers, instance.code, program, layout, bodyId);
    const manual = manualSlots(instance.code, layout, uses);
    const references =
        form.waits || form.yields ? null : uses.references(program, instance.code, instance.signature, manual);
    const locals = layout.rounds.locals(bodyId, instance.code, uses.stays.outline);
    const frame = new Frame(tree.bindings.count(), plan, form, layout, uses);
    let nextPart = frame.first + body.slotCount();
    let names = new SlotWords(body, frame.first, form.yields);
    for (let i: uint32 = 0; i < body.slotCount(); i += 1) {
        const slot = body.slot(new Id<Slot>(i));
        const mode = uses.original(i) ? readPassing : slot.content;
        const physical = layout.environments.transferred(bodyId, i)
            ? new Type("_", null, null, null)
            : physicalLocal(tree, program, uses, slot, i);
        const whole = uses.whole(i);
        const reference =
            whole ||
            (physical === null &&
                references !== null &&
                references.at(i) !== 0 &&
                pointer(program, slot.type, mode, layout));
        const local = uses.localFrame(i);
        const type = whole
            ? wholeReference(tree, forms, slot)
            : physical === null
              ? contentType(tree, forms, slot.type, mode, false)
              : physical;
        if (type === null) {
            return internal("slot representation", place);
        }
        const pending = frame.pending(instance.code, new Id<Slot>(i));
        const special = !pending && manual.at(i) !== 0;
        const role = slot.role;
        if (is<CaptureSlot>(role) && !instance.consumes) {
            if (receiver === null) {
                return internal("the capture environment", place);
            }
            const capture = tree.bindings.add(new Binding(null, null, false, new Member(receiver, role.position)));
            if (layout.environments.bounded(bodyId) && pointer(program, slot.type, slot.content, layout)) {
                tree.markReference(capture);
            }
            continue;
        }
        const building = frame.building(new Id<Slot>(i));
        let parts: Id<Binding> | null = null;
        if (building ? !frame.assembled : special && manual.at(i) === 2) {
            const fields = program.fieldsOf(slot.type);
            if (fields !== null && fields.count !== 0) {
                parts = new Id<Binding>(nextPart);
                nextPart += fields.count;
            }
        }
        const binding = tree.bindings.add(
            new Binding(
                parts,
                names.local(program, slot, i, special || pending || building || local > 0),
                special || parts !== null,
                null,
            ),
        );
        if (local > 1 && local !== immediateTask && local !== directSequence) {
            statements.append(tree.addStatement(new PinnedFrame(binding, null, 0, local)));
        }
        if (reference) {
            tree.markReference(binding);
        }
        if ((building && frame.assembled) || uses.choices.temporary(i)) {
            continue;
        }
        const round: uint32 = locals.count() === 0 ? 0 : locals.at(i);
        if (round === 0) {
            declareSlot(tree, statements, new Parameter(binding, type), pending, is<InputSlot>(role));
        } else {
            roundSlot(tree, frame.first + round - 1, new Parameter(binding, type), pending);
        }
        if (is<CaptureSlot>(role) && receiver !== null) {
            captureField(tree, statements, receiver, role, binding);
        }
    }
    if (!declareParts(tree, forms, body, frame, statements)) {
        return internal("partial object fields", place);
    }
    if (!parametersOf(tree, forms, frame, instance, inputs)) {
        return internal("input representation", place);
    }
    const refused = writeBody(tree, program, frame, instance.code, statements);
    if (refused !== null) {
        return refused;
    }
    const effects = routineEffects(tree, program, instance, frame, first);
    const block = tree.block(statements);
    let routine = new Routine(instance.name, tree.parameters.run(inputs), result, block, effects);
    routine.holdsExecutor = frame.waits && !frame.yields && bodyExecutor(layout.selection, bodyId);
    routine.scoped = layout.environments.lifetime(bodyId, false) || layout.environments.lifetime(bodyId, true);
    tree.items.add(routine);
    return null;
}

function captureField(
    tree: mut<Tree>,
    statements: mut<IdList<Statement>>,
    receiver: Id<Binding>,
    role: CaptureSlot,
    binding: Id<Binding>,
): void {
    const owner = tree.read(receiver);
    const field = tree.expressions.add(new Field(owner, localField(role.position)));
    statements.append(tree.addStatement(new Assign(binding, field)));
}

function writeBody(
    tree: mut<Tree>,
    program: Program,
    frame: Frame,
    code: Verified,
    statements: mut<IdList<Statement>>,
): Refusal | null {
    const keep = keptStorage(code, frame, tree);
    const plan = project(program, frame.layout.selection, frame.uses.body, keep);
    const ending = new Ending(tree, code, frame, program, move(plan));
    const closures = new Closures(tree, frame, code, program, statements);
    const prefixes = new Prefixes(code, tree, statements, program, frame.uses.stays.outline);
    const writer = new Writer(frame, move(ending), move(closures), new Outline(code.body), move(prefixes));
    return writer.root(tree, statements);
}

function usesAcknowledgement(tree: Tree, first: uint32): boolean {
    for (let i: uint32 = first; i < tree.expressions.count(); i += 1) {
        const row = tree.expressions.row(i);
        if (is<Element>(row) && row.premise !== null) {
            return true;
        }
    }
    return false;
}

function routineEffects(tree: mut<Tree>, program: Program, instance: Source, frame: Frame, first: uint32): Effects {
    const attributes = marks(tree, program, frame.layout, instance.origin, null);
    const allOperations = instance.code.body.operationCount();
    const suspended = frame.waits || frame.yields;
    const inline =
        instance.signature.receiver &&
        !suspended &&
        allOperations <= 64 &&
        program.attributes.find(instance.origin, attrInline) === null;
    const fails = frame.waits
        ? !instance.code.effect().same(neverFails)
        : frame.layout.selection.failures.body(frame.uses.body);
    return new Effects(
        !frame.yields && fails,
        new Convention(frame.waits, frame.yields, frame.uses.callsSelf(), usesAcknowledgement(tree, first)),
        attributes,
        inline,
        frame.layout.rounds.producer(frame.uses.body),
    );
}

function roundSlot(tree: mut<Tree>, source: uint32, variable: Parameter, pending: boolean): void {
    let rows = new IdList<Statement>();
    declareSlot(tree, rows, variable, pending, false);
    tree.local(source, rows);
}

function declareSlot(
    tree: mut<Tree>,
    statements: mut<IdList<Statement>>,
    variable: Parameter,
    pending: boolean,
    input: boolean,
): void {
    if (pending) {
        const held = new Type("Option", tree.types.add(variable.type), null, null);
        statements.append(tree.addStatement(new Declare(new Parameter(variable.name, held))));
        const empty = tree.expressions.add(new Optional(null));
        statements.append(tree.addStatement(new Assign(variable.name, empty)));
    } else if (tree.bindings.at(variable.name).manual) {
        statements.append(tree.addStatement(new Storage(variable, input)));
    } else if (!input) {
        statements.append(tree.addStatement(new Declare(variable)));
    }
}

function declareParts(
    tree: mut<Tree>,
    forms: Forms,
    body: Body,
    frame: Frame,
    statements: mut<IdList<Statement>>,
): boolean {
    for (let i: uint32 = 0; i < body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        const parts = tree.bindings.at(frame.name(slot)).parts;
        if (parts === null) {
            continue;
        }
        const fields = forms.program.fieldsOf(body.slot(slot).type);
        if (fields === null || parts.position !== tree.bindings.count()) {
            return false;
        }
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const row = forms.program.field(forms.program.at(fields, j));
            const type = contentType(tree, forms, row.type, row.content, false);
            if (type === null) {
                return false;
            }
            const binding = tree.bindings.add(new Binding(null, "part", true, null));
            statements.append(tree.addStatement(new Storage(new Parameter(binding, type), false)));
        }
    }
    return true;
}

function declareFields(
    tree: mut<Tree>,
    forms: Forms,
    plan: ConstructionPlan,
    body: Body,
    out: mut<IdList<Statement>>,
): boolean {
    const object = plan.object;
    if (object === null || plan.fields === 0) {
        return true;
    }
    const fields = forms.program.fieldsOf(body.slot(object).type);
    if (fields === null) {
        return false;
    }
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const row = forms.program.field(forms.program.at(fields, i));
        const type = contentType(tree, forms, row.type, row.content, false);
        if (type === null) {
            return false;
        }
        const binding = tree.bindings.add(new Binding(null, "part", false, null));
        out.append(tree.addStatement(new Declare(new Parameter(binding, type))));
    }
    return true;
}

function receiverOf(tree: Tree, instance: Source, type: Type): boolean {
    const item = instance.name;
    if (!instance.signature.receiver || !is<RoutineName>(item)) {
        return false;
    }
    const owner = item.owner;
    if (owner === null) {
        return false;
    }
    const inner = type.inner;
    const target = concat("crate::", owner);
    if (inner === null) {
        return type.name === target;
    }
    return (type.name === "&" || type.name === "&mut") && tree.types.at(inner).name === target;
}

function parametersOf(
    tree: mut<Tree>,
    forms: Forms,
    frame: Frame,
    instance: Source,
    inputs: mut<IdList<Parameter>>,
): boolean {
    const body: borrow<Body> = instance.code.body;
    for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
        const slot = body.at(body.inputs, i);
        const input = body.slot(slot);
        const scoped = frame.layout.environments.lifetime(frame.uses.body, false);
        let type: Type | null = null;
        if (frame.layout.environments.job(frame.uses.body, slot.position)) {
            const job = new Type("tsonic_runtime::scope::Job<'scope>", null, null, null);
            type = input.content.owned()
                ? job
                : new Type(input.content.mutable() ? "&mut" : "&", tree.types.add(job), null, null);
        } else if (scoped && frame.layout.environments.group(input.type)) {
            const token = new Type(concat(frame.layout.structs.path(input.type), "<'scope, '_>"), null, null, null);
            type = new Type("&", tree.types.add(token), null, null);
        } else if (frame.uses.whole(slot.position)) {
            type = wholeReference(tree, forms, input);
        } else {
            type = contentType(
                tree,
                forms,
                input.type,
                input.content,
                lendsInput(forms.program, instance.signature, i),
            );
        }
        if (type === null) {
            return false;
        }
        if (type.name === "&" || type.name === "&mut") {
            tree.markReference(frame.name(slot));
        }
        if (
            i === 0 &&
            !frame.yields &&
            !tree.bindings.at(frame.name(slot)).manual &&
            receiverOf(tree, instance, type)
        ) {
            tree.markReceiver(frame.name(slot));
        }
        inputs.append(tree.parameters.add(new Parameter(frame.name(slot), type)));
    }
    if (!bodyExecutor(frame.layout.selection, frame.uses.body)) {
        return true;
    }
    return callerParameter(tree, frame.layout, inputs, frame.waits && !frame.yields) !== null;
}

function environmentInput(
    tree: mut<Tree>,
    inputs: mut<IdList<Parameter>>,
    instance: Source,
    layout: Layout,
    body: uint32,
): Id<Binding> | null {
    const name = instance.captures;
    if (name === null) {
        return null;
    }
    const id = tree.bindings.add(new Binding(null, "environment", false, null));
    const path = layout.environments.lifetime(body, true) ? concat(name, "<'scope>") : name;
    const environment = new Type(path, null, null, null);
    if (instance.consumes) {
        inputs.append(tree.parameters.add(new Parameter(id, environment)));
        return id;
    }
    const record = tree.types.add(environment);
    if (layout.environments.reference(body)) {
        tree.markReference(id);
        const mode = layout.environments.exclusive(body) ? "&mut" : "&";
        inputs.append(tree.parameters.add(new Parameter(id, new Type(mode, record, null, null))));
    } else {
        inputs.append(tree.parameters.add(new Parameter(id, new Type("*mut", record, null, null))));
    }
    return id;
}
