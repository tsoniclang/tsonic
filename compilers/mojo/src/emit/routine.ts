import { positionType } from "./values/position.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { attrCname, attrDeprecated, attrInline } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { kindNever } from "@types/domains/domains";
import { ownedPassing, type TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { runtimeFailure } from "../runtime/catalog.js";
import { ElementVariant } from "../selection/elements.js";
import { reference } from "./frame/expression.js";
import { receiver, Subscript } from "../tree/expression.js";
import type { Block } from "../tree/block.js";
import type { Run } from "../tree/run.js";
import { Deprecation, Routine, RoutineLabels } from "../tree/routine.js";
import { type Parameter, Outcome, type Type } from "../tree/type.js";
import { Writer } from "./body.js";
import { Frame, inputHeld } from "./frame/frame.js";
import { Incoming, inputSlot } from "./slots/incoming.js";
import type { Link } from "./frame/link.js";
import { type Plan, planBody } from "./slots/plan.js";
import { Source } from "./frame/source.js";
import { contentType } from "./types/typing.js";

// The type of the result, or null if there is none. `output` is the one in the source.
function given(frame: mut<Frame>, source: Source, output: TypeId): Id<Type> | null {
    if (source.returnsPosition) {
        const paths = frame.link.names.elements.positions.returns.paths(source.body);
        return positionType(frame.link, paths);
    }
    const result = source.code.body.result;
    if (result !== null) {
        return contentType(frame.link, result.type, result.content);
    }
    // Mojo has to know that nothing goes on after a call of a function that never returns.
    return source.program.types.kind(output).same(kindNever) ? contentType(frame.link, output, ownedPassing) : null;
}

// The statements of a body. Its inputs have their names already.
export function writeStatements(frame: mut<Frame>, source: Source, plan: Plan): void {
    let writer = new Writer(frame, source, plan);
    const object = source.object;
    if (object !== null && writer.frame.link.gpu.device === null && !plan.homes.stored(object)) {
        const self = writer.frame.link.tree.expressions.add(receiver);
        writer.frame.settle(object, self);
    }
    writer.root();
}

// The function of the output for a function of the program. `extra` are the inputs that the source does not have.
export function instanceBody(
    link: mut<Link>,
    program: Program,
    layout: Layout,
    id: InstanceId,
    extra: IdList<Parameter> | ElementVariant,
): Routine {
    const code: borrow<Verified> = program.instance(id).code;
    let source = new Source(program, layout, code, layout.bodies.instance(id));
    const result = program.instance(id).signature.result;
    let frame = new Frame(link, code.body.slotCount());
    if (is<ElementVariant>(extra)) {
        if (extra.pair === null) {
            source.returnPositions();
        } else {
            source.elements = extra.pair;
        }
        return writeBody(frame, source, result, new IdList<Parameter>());
    }
    source.method = frame.link.gpu.device === null && frame.link.names.methods.name(id) !== null;
    return writeBody(frame, source, result, extra);
}

// The same input conventions serve ordinary functions and consuming producers.
export function bindInputs(frame: mut<Frame>, source: Source, incoming: Incoming): void {
    frame.loop = incoming.loop;
    if (source.method) {
        const self = frame.link.tree.expressions.add(receiver);
        frame.settle(inputSlot(source, 0), self);
    }
    for (let position: uint32 = 0; position < incoming.bindings.count(); position += 1) {
        const slot = inputSlot(source, source.method ? position + 1 : position);
        const row = source.slot(slot);
        const held = inputHeld(frame.link, row.type, row.content);
        const name = incoming.bindings.at(position);
        if (frame.link.tree.bindings.at(name).capture) {
            frame.reads.append(name);
        }
        const owner = incoming.owner;
        const elements = source.elements;
        if (owner !== null && elements !== null && elements.projects(position)) {
            const index = reference(frame.link.tree, name);
            const value = frame.link.tree.expressions.add(new Subscript(owner, index));
            frame.settle(slot, value);
        } else {
            frame.bind(slot, name, held);
        }
    }
}

// The function of the output for a body that does not wait. `output` is the type of its result in the source.
export function writeBody(frame: mut<Frame>, source: mut<Source>, output: TypeId, extra: IdList<Parameter>): Routine {
    const plan = planBody(source, frame.link);
    const incoming = new Incoming(frame.link, source, extra);
    bindInputs(frame, source, incoming);
    writeStatements(frame, source, plan);
    const body = frame.finish();
    const object = source.object;
    const type =
        object === null
            ? given(frame, source, output)
            : frame.link.gpu.device === null
              ? null
              : contentType(frame.link, source.slot(object).type, ownedPassing);
    const parameters = frame.link.tree.parameters.run(incoming.parameters);
    const error =
        frame.link.gpu.device === null && source.layout.selected.failures.body(source.body)
            ? frame.link.runtimeType(runtimeFailure)
            : null;
    return sourceRoutine(frame.link, source.body, parameters, new Outcome(type, error), body);
}

// The declaration is shared by its closed instances. A device copy has no host symbol.
export function sourceRoutine(
    link: mut<Link>,
    body: uint32,
    inputs: Run<Parameter>,
    outcome: Outcome,
    code: Block,
): Routine {
    if (body >= link.layout.bodies.instances || link.program.attributes.count() === 0) {
        return new Routine(inputs, outcome, code, false, null);
    }
    const id = new Id<InstanceKey>(body);
    const subject = link.program.instance(id).origin;
    const inline = link.program.attributes.find(subject, attrInline) !== null;
    const name = link.gpu.device === null ? link.program.attributes.find(subject, attrCname) : null;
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
