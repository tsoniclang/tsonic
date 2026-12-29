import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import { Call, externalOfTarget } from "@core/operations/call";
import type { Slot } from "@core/storage/slot";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { KernelLaunch } from "@program/rows/kernels";
import type { Program } from "@program/rows/program";
import { Spot } from "../values/place.js";
import { typeOf1 } from "../types/typing.js";
import type { Layout } from "../../layout/layout.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeKnown, runtimePlaceas } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { type Expression, receiver } from "../../tree/expression.js";
import { intrinsicBool, intrinsicError } from "../../tree/intrinsic.js";
import { copyNever, FunctionItem, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Capturing, Evaluate, If, Inferred, type Statement, Variable } from "../../tree/statement.js";
import { conventionChange, conventionRead, Outcome, Parameter, type Type } from "../../tree/type.js";
import {
    type ExpressionId,
    integer,
    invoke,
    invoke1,
    invoke2,
    load,
    member,
    method0,
    method1,
    method2,
    reference,
    text,
    truth,
    typeValue,
} from "../frame/expression.js";
import { behind, Frame, heldAs, heldValue } from "../frame/frame.js";
import { type Link, placeText } from "../frame/link.js";
import { Source } from "../frame/source.js";
import { writeBody } from "../routine.js";
import { deviceForm, encode, Projection } from "../types/device.js";
import { environment, fixedForm, nested } from "../types/fixed.js";
import {
    captureCount,
    captureName,
    captureSlot,
    environmentPointer,
    environmentType,
    lends,
    objectName,
} from "../types/environment.js";
import { applied } from "./apply.js";

function provider(link: Link, launch: KernelLaunch): string {
    const host = rowAt(link.program.kernels.hosts, launch.host);
    const code = link.layout.bodies.code(link.program, host.body);
    const operation = code.body.row(launch.operation).operation;
    const target = is<Call>(operation)
        ? externalOfTarget(link.layout.demand.target(host.body, launch.operation, operation))
        : null;
    if (target === null) {
        throw new Error("A launch without a native provider");
    }
    return link.names.functions.at(target).module;
}

function nativeType(link: mut<Link>, name: string): Id<Type> {
    const module = link.gpu.provider;
    const binding = link.library(module, name);
    return link.plain(binding);
}

// A local evaluated before the closure is built. No host object enters the closure by reference.
function local(link: mut<Link>, body: mut<IdList<Statement>>, name: string, value: ExpressionId): ExpressionId {
    const binding = link.tree.bindings.add(new Binding(name));
    body.append(link.tree.addStatement(new Inferred(binding, value, false)));
    return reference(link.tree, binding);
}

function captureParameters(frame: mut<Frame>, source: Source, bindings: uint32, extra: mut<IdList<Parameter>>): void {
    for (let i: uint32 = 0; i < source.code.body.captures.count; i += 1) {
        const slot = source.code.body.at<Slot>(source.code.body.captures, i);
        const fixed = source.program.kernels.fixed(bindings, slot);
        const type = fixed === null ? deviceForm(frame.link, source.slot(slot).type) : fixedForm(frame.link, fixed);
        const binding = frame.link.tree.bindings.add(new Binding(captureName(i)));
        extra.append(frame.link.tree.parameters.add(new Parameter(conventionRead, binding, type)));
        frame.bind(slot, binding, heldValue);
    }
}

// Device routines have a position context even when the source function does not name one.
function routine(link: mut<Link>, program: Program, layout: Layout, index: uint32): void {
    const closed = rowAt(program.kernels.devices, index);
    const code = layout.bodies.code(program, closed.body);
    const binding = link.deviceRoutine(index);
    const type = nativeType(link, "At");
    const at = link.tree.bindings.add(new Binding("position"));
    let extra = new IdList<Parameter>();
    extra.append(link.tree.parameters.add(new Parameter(conventionRead, at, type)));
    let source = new Source(program, layout, code, closed.body);
    let frame = new Frame(link, code.body.slotCount());
    captureParameters(frame, source, closed.bindings, extra);
    frame.link.gpu.device = index;
    frame.link.gpu.position = reference(frame.link.tree, at);
    const output = layout.result(program, closed.body);
    const body = writeBody(frame, source, output, extra);
    frame.link.item(new FunctionItem(binding, body));
    frame.link.gpu.device = null;
    frame.link.gpu.position = null;
}

function routines(link: mut<Link>, program: Program, layout: Layout, launch: KernelLaunch): void {
    link.gpu.variant();
    link.deviceRoutine(launch.entry);
    for (let i: uint32 = 0; i < link.gpu.routines.count(); i += 1) {
        const index = link.gpu.routines.leftAt(i);
        routine(link, program, layout, index);
    }
}

function requirements(link: mut<Link>, launch: KernelLaunch, plan: ExpressionId, body: mut<IdList<Statement>>): void {
    for (let i: uint32 = 0; i < rowCount(launch.plan.requirements); i += 1) {
        const feature = rowAt(launch.plan.requirements, i);
        if (!launch.plan.enabled(link.gpu.answers, feature.guard)) {
            continue;
        }
        const name = text(link.tree, feature.name);
        const call = method1(link.tree, plan, "require", name);
        body.append(link.tree.addStatement(new Evaluate(call, true)));
    }
    for (let i: uint32 = 0; i < rowCount(link.gpu.origins); i += 1) {
        const origin = rowAt(link.gpu.origins, i);
        const message = rowAt(link.gpu.messages, i);
        const site = placeText(link.program, origin);
        const number = integer(link.tree, origin.node.position + 1);
        const value = text(link.tree, message === "" ? site : concat(concat(site, " "), message));
        const call = method2(link.tree, plan, "place", number, value);
        body.append(link.tree.addStatement(new Evaluate(call, true)));
    }
}

class Submission {
    readonly launch: borrow<KernelLaunch, launch>;
    readonly plan: ExpressionId;
    body: IdList<Statement>;
    private leaf: uint32;

    constructor(launch: KernelLaunch, plan: ExpressionId) {
        this.launch = launch;
        this.plan = plan;
        this.body = new IdList<Statement>();
        this.leaf = 0;
    }

    private projected(
        this: mut<Submission>,
        link: mut<Link>,
        fixed: uint32,
        object: ExpressionId,
        i: uint32,
    ): ExpressionId {
        const id = environment(link.program, fixed);
        if (id === null) {
            throw new Error("A field of an empty kernel environment");
        }
        const slot: Slot = captureSlot(link.program, id, i);
        const held = heldAs(link, slot.type, slot.content);
        const field = member(link.tree, object, captureName(i));
        const source = behind(link.tree, field, held);
        const inner = nested(link.program, fixed, id, i);
        if (inner !== null) {
            return this.callable(link, inner, source);
        }
        const capture = rowAt(this.launch.captures, this.leaf);
        if (capture.fixed !== fixed || capture.position !== i) {
            throw new Error("Inconsistent device capture order");
        }
        const projection = new Projection(this.plan, this.leaf, 0, 0);
        this.leaf += 1;
        return encode(link, this.launch, projection, new Spot(source, capture.type, slot.content));
    }

    private callable(this: mut<Submission>, link: mut<Link>, fixed: uint32, source: ExpressionId): ExpressionId {
        const id = environment(link.program, fixed);
        if (id === null) {
            return truth(link.tree, false);
        }
        const raw = member(link.tree, source, objectName);
        const type = environmentType(link, id);
        const pointer = applied(link, runtimeKnown, type, raw);
        const object = load(link.tree, pointer, true);
        let fields = new IdList<Expression>();
        for (let i: uint32 = 0; i < captureCount(link.program, id); i += 1) {
            fields.append(this.projected(link, fixed, object, i));
        }
        const form = fixedForm(link, fixed);
        const make = typeValue(link.tree, form);
        return invoke(link.tree, make, fields);
    }

    private captures(this: mut<Submission>, link: mut<Link>, inputs: mut<IdList<Expression>>): void {
        const fixed = this.launch.kernel;
        const id = environment(link.program, fixed);
        if (id === null) {
            return;
        }
        const self = link.tree.expressions.add(receiver);
        const pointer = member(link.tree, self, "captured");
        const stored = load(link.tree, pointer, true);
        const form = environmentType(link, id);
        const object =
            link.tree.types.at(form).inputs.count === 0 ? stored : applied(link, runtimePlaceas, form, stored);
        for (let i: uint32 = 0; i < captureCount(link.program, id); i += 1) {
            const value = this.projected(link, fixed, object, i);
            const slot: Slot = captureSlot(link.program, id, i);
            const inner = nested(link.program, fixed, id, i);
            const type = inner === null ? deviceForm(link, slot.type) : fixedForm(link, inner);
            const binding = link.tree.bindings.add(new Binding(captureName(i)));
            const input = reference(link.tree, binding);
            if (link.gpu.needsPacking(type.position)) {
                const module = link.gpu.provider;
                const wrapper = link.library(module, "DeviceCapture");
                const carrier = typeOf1(link, wrapper, type);
                const make = typeValue(link.tree, carrier);
                const packed = invoke1(link.tree, make, value);
                this.body.append(link.tree.addStatement(new Variable(binding, carrier, packed)));
                inputs.append(method0(link.tree, input, "value"));
            } else {
                this.body.append(link.tree.addStatement(new Variable(binding, type, value)));
                inputs.append(input);
            }
        }
    }

    private position(this: mut<Submission>, link: mut<Link>, inner: mut<IdList<Statement>>): ExpressionId {
        const first = member(link.tree, this.plan, "grid");
        const grid = local(link, this.body, "grid", first);
        const second = member(link.tree, this.plan, "note");
        const note = local(link, this.body, "note", second);
        const module = link.gpu.provider;
        const binding = link.library(module, "At");
        const constructor = reference(link.tree, binding);
        const value = invoke2(link.tree, constructor, grid, note);
        return local(link, inner, "at", value);
    }

    write(this: mut<Submission>, link: mut<Link>): Block {
        requirements(link, this.launch, this.plan, this.body);
        let inner = new IdList<Statement>();
        const at = this.position(link, inner);
        let inputs = new IdList<Expression>();
        inputs.append(at);
        this.captures(link, inputs);
        inputs.append(at);
        const entry = link.deviceRoutine(this.launch.entry);
        const callee = reference(link.tree, entry);
        const run = invoke(link.tree, callee, inputs);
        let yes = new IdList<Statement>();
        yes.append(link.tree.addStatement(new Evaluate(run, true)));
        const guarded = link.tree.block(yes);
        const active = method0(link.tree, at, "active");
        inner.append(link.tree.addStatement(new If(active, guarded, null)));
        const name = link.tree.bindings.add(new Binding(concat("kernel_", decimal(entry.position))));
        const closure = link.tree.block(inner);
        const parameters = link.tree.parameters.run(new IdList<Parameter>());
        const routine = new Routine(parameters, new Outcome(null, null), closure, false, null);
        this.body.append(link.tree.addStatement(new Capturing(name, routine, null)));
        const value = reference(link.tree, name);
        const enqueue = method1(link.tree, this.plan, "enqueue", value);
        this.body.append(link.tree.addStatement(new Evaluate(enqueue, true)));
        return link.tree.block(this.body);
    }
}

// A query is answered by the selected device before encoding, including for nested tests in helpers.
class Variants {
    private readonly launch: borrow<KernelLaunch, launch>;
    private readonly plan: ExpressionId;
    private readonly program: borrow<Program, program>;
    private readonly layout: borrow<Layout, layout>;

    constructor(program: Program, layout: Layout, launch: KernelLaunch, plan: ExpressionId) {
        this.program = program;
        this.layout = layout;
        this.launch = launch;
        this.plan = plan;
    }

    write(link: mut<Link>): Block {
        const index = this.launch.plan.question(link.gpu.answers);
        if (index === null) {
            routines(link, this.program, this.layout, this.launch);
            let submit = new Submission(this.launch, this.plan);
            return submit.write(link);
        }
        const name = text(link.tree, rowAt(this.launch.plan.queries, index).name);
        const test = method1(link.tree, this.plan, "has", name);
        link.gpu.answers.replace(index, 1);
        const yes = this.write(link);
        link.gpu.answers.replace(index, 2);
        const no = this.write(link);
        link.gpu.answers.replace(index, 0);
        let statements = new IdList<Statement>();
        statements.append(link.tree.addStatement(new If(test, yes, no)));
        return link.tree.block(statements);
    }
}

function submission(link: mut<Link>, program: Program, layout: Layout, index: uint32, binding: Id<Binding>): void {
    const launch = rowAt(program.kernels.launches, index);
    link.gpu.launch = index;
    link.gpu.provider = provider(link, launch);
    link.gpu.answers = zeros(rowCount(launch.plan.queries));
    const module = link.gpu.provider;
    const trait = link.library(module, "Kernel");
    const id = environment(program, launch.kernel);
    link.inside = true;
    const value = id === null ? link.plain(intrinsicBool) : environmentPointer(link, id);
    link.inside = false;
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("captured", value)));
    const plan = link.tree.bindings.add(new Binding("plan"));
    const type = nativeType(link, "Launch");
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionChange, plan, type)));
    const argument = reference(link.tree, plan);
    const variants = new Variants(program, layout, launch, argument);
    const body = variants.write(link);
    const parameters = link.tree.parameters.run(inputs);
    const error = link.plain(intrinsicError);
    const routine = new Routine(parameters, new Outcome(null, error), body, false, null);
    let methods = new IdList<Method>();
    methods.append(link.tree.methods.add(new Method("submit", conventionRead, null, routine)));
    const form = new StructForm(id !== null && lends(link, id, false), id !== null, copyNever, null, trait);
    const data = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, data, functions, null));
    link.gpu.launch = null;
}

export function writeSubmissions(link: mut<Link>, program: Program, layout: Layout): void {
    for (let i: uint32 = 0; i < link.gpu.submissions.count(); i += 1) {
        const index = link.gpu.submissions.leftAt(i);
        const binding = new Id<Binding>(link.gpu.submissions.valueAt(i));
        submission(link, program, layout, index, binding);
    }
}
