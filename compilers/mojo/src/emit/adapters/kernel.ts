import { protocolChanges } from "../frame/origins.js";
import { DeviceVariant } from "../frame/kernel.js";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type borrow, Error, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { KernelLaunch } from "@program/rows/kernels";
import type { Program } from "@program/rows/program";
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
import { conventionChange, conventionRead, Outcome, Parameter } from "../../tree/type.js";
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
    shown,
} from "../frame/expression.js";
import { type Link, placeText } from "../frame/link.js";
import { writeBody } from "../body.js";
import { encode, Projection } from "../types/device.js";
import { type FixedField, capture, environment, fixedCapture, fixedLayout, storedField } from "../types/fixed.js";
import {
    captureCount,
    captureName,
    environmentPointer,
    environmentType,
    lends,
    objectName,
} from "../types/environment.js";
import { applied } from "./apply.js";
import { Device } from "@program/targets/control/bodies";
import type { ExternalKey } from "@core/storage/key";

function provider(link: Link, index: uint32): string {
    const key = link.gpu.providers.lookup(index, 0);
    if (key === null) {
        throw new Error("Missing native launch provider");
    }
    return link.names.functions.at(new Id<ExternalKey>(key)).module;
}

// A local evaluated before the closure is built. No host object enters the closure by reference.
function local(link: mut<Link>, body: mut<IdList<Statement>>, name: string, value: ExpressionId): ExpressionId {
    const binding = link.tree.bindings.add(new Binding(name));
    body.append(link.tree.addStatement(new Inferred(binding, value, false)));
    return reference(link.tree, binding);
}

function routine(link: mut<Link>, program: Program, layout: Layout, index: uint32): void {
    const binding = link.deviceRoutine(index);
    const body = writeBody(link, program, layout.selected, index, new Device());
    link.item(new FunctionItem(binding, body));
}

function routines(link: mut<Link>, program: Program, layout: Layout, launch: KernelLaunch): void {
    link.deviceRoutine(layout.selected.facts.kernels.deviceNumber(launch.entry));
    for (let i: uint32 = 0; i < link.current().routines.count(); i += 1) {
        const index = link.current().routines.leftAt(i);
        routine(link, program, layout, index);
    }
}

function requirements(link: mut<Link>, launch: KernelLaunch, plan: ExpressionId, body: mut<IdList<Statement>>): void {
    for (let i: uint32 = 0; i < rowCount(launch.plan.requirements); i += 1) {
        const feature = rowAt(launch.plan.requirements, i);
        if (!launch.plan.enabled(link.current().answers, feature.guard)) {
            continue;
        }
        const name = text(link.tree, feature.name);
        const call = method1(link.tree, plan, "require", name);
        body.append(link.tree.addStatement(new Evaluate(call, true)));
    }
    for (let i: uint32 = 0; i < rowCount(link.current().origins); i += 1) {
        const origin = rowAt(link.current().origins, i);
        const message = rowAt(link.current().messages, i);
        const site = placeText(link.program, origin);
        const diagnostic = message === "" ? site : concat(concat(site, " "), message);
        const number = integer(link.tree, i + 1);
        const value = text(link.tree, diagnostic);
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
        slot: FixedField,
        object: ExpressionId,
        i: uint32,
    ): ExpressionId {
        const field = member(link.tree, object, captureName(i));
        const source = slot.owned ? field : load(link.tree, field, true);
        const inner = slot.layout;
        if (inner !== null) {
            return this.callable(link, inner, source);
        }
        const capture = rowAt(this.launch.captures, this.leaf);
        if (capture.position !== i) {
            throw new Error("Inconsistent device capture order");
        }
        const projection = new Projection(this.plan, this.leaf, 0, 0);
        this.leaf += 1;
        return encode(link, this.launch, projection, source);
    }

    private callable(this: mut<Submission>, link: mut<Link>, fixed: uint32, source: ExpressionId): ExpressionId {
        const id = rowAt(link.layout.selected.facts.kernels.environments, fixed).closure;
        const count = rowCount(rowAt(link.layout.selected.facts.kernels.environments, fixed).fields);
        if (id === null || count === 0) {
            return truth(link.tree, false);
        }
        const raw = member(link.tree, source, objectName);
        const type = environmentType(link, id);
        const pointer = applied(link, runtimeKnown, type, raw);
        const object = load(link.tree, pointer, true);
        let fields = new IdList<Expression>();
        for (let i: uint32 = 0; i < count; i += 1) {
            const field = storedField(link, fixed, i);
            fields.append(this.projected(link, field, object, i));
        }
        const form = fixedLayout(link, fixed);
        const make = typeValue(link.tree, form);
        return invoke(link.tree, make, fields);
    }

    private captures(this: mut<Submission>, link: mut<Link>, inputs: mut<IdList<Expression>>): void {
        const fixed = link.layout.selected.facts.kernels.deviceNumber(this.launch.entry);
        const id = environment(link, fixed);
        if (id === null) {
            return;
        }
        const self = link.tree.addExpression(receiver);
        const pointer = member(link.tree, self, "captured");
        const stored = load(link.tree, pointer, true);
        const form = environmentType(link, id);
        const object =
            link.tree.types.at(form).inputs.count === 0 ? stored : applied(link, runtimePlaceas, form, stored);
        for (let i: uint32 = 0; i < captureCount(link, id); i += 1) {
            const field = capture(link, fixed, i);
            const value = this.projected(link, field, object, i);
            const type = fixedCapture(link, fixed, i);
            const binding = link.tree.bindings.add(new Binding(captureName(i)));
            const input = reference(link.tree, binding);
            if (link.gpu.needsPacking(type.position)) {
                const module = link.current().provider;
                const wrapper = link.library(module, "DeviceCapture");
                const carrier = link.typeOf1(wrapper, type);
                const make = typeValue(link.tree, carrier);
                const packed = invoke1(link.tree, make, value);
                this.body.append(link.tree.addStatement(new Variable(binding, carrier, packed)));
                inputs.append(shown(link.tree, input, "value"));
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
        const module = link.current().provider;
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
        const index = link.layout.selected.facts.kernels.deviceNumber(this.launch.entry);
        const entry = link.deviceRoutine(index);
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
    private readonly launch: borrow<KernelLaunch, program>;
    private readonly plan: ExpressionId;
    private readonly program: borrow<Program, program>;
    private readonly layout: borrow<Layout, layout>;
    private readonly index: uint32;
    private readonly module: string;
    private answers: Uint32Vector;

    constructor(program: Program, layout: Layout, index: uint32, plan: ExpressionId, module: string) {
        const launch = rowAt(program.kernels.launches, index);
        this.program = program;
        this.layout = layout;
        this.launch = launch;
        this.plan = plan;
        this.index = index;
        this.module = module;
        this.answers = zeros(rowCount(launch.plan.queries));
    }
    write(this: mut<Variants>, link: mut<Link>): Block {
        const index = this.launch.plan.question(this.answers);
        if (index === null) {
            link.variant = new DeviceVariant(this.index, this.module, this.answers);
            routines(link, this.program, this.layout, this.launch);
            if (link.variant === null) {
                throw new Error("Missing variant at submission");
            }
            link.variant.device = false;
            let submit = new Submission(this.launch, this.plan);
            const body = submit.write(link);
            link.variant = null;
            return body;
        }
        const name = text(link.tree, rowAt(this.launch.plan.queries, index).name);
        const test = method1(link.tree, this.plan, "has", name);
        this.answers.replace(index, 1);
        const yes = this.write(link);
        this.answers.replace(index, 2);
        const no = this.write(link);
        this.answers.replace(index, 0);
        let statements = new IdList<Statement>();
        statements.append(link.tree.addStatement(new If(test, yes, no)));
        return link.tree.block(statements);
    }
}

function submission(link: mut<Link>, program: Program, layout: Layout, index: uint32, binding: Id<Binding>): void {
    const launch = rowAt(program.kernels.launches, index);
    const module = provider(link, index);
    const trait = link.library(module, "Kernel");
    const id = environment(link, layout.selected.facts.kernels.deviceNumber(launch.entry));
    link.inside = true;
    const value = id === null ? link.plain(intrinsicBool) : environmentPointer(link, id);
    link.inside = false;
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("captured", value)));
    const plan = link.tree.bindings.add(new Binding("plan"));
    const launchType = link.library(module, "Launch");
    const type = link.plain(launchType);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionChange, plan, type)));
    const argument = reference(link.tree, plan);
    let variants = new Variants(program, layout, index, argument, module);
    const body = variants.write(link);
    const parameters = link.tree.parameters.run(inputs);
    const error = link.plain(intrinsicError);
    const routine = new Routine(parameters, new Outcome(null, error), body, false, null);
    let methods = new IdList<Method>();
    methods.append(link.tree.methods.add(new Method("submit", conventionRead, null, routine)));
    const form = new StructForm(
        id !== null && lends(link, id, false),
        protocolChanges(link, id !== null),
        copyNever,
        null,
        trait,
    );
    const data = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, data, functions, null));
}

export function writeSubmissions(link: mut<Link>, program: Program, layout: Layout): void {
    for (let i: uint32 = 0; i < link.gpu.submissions.count(); i += 1) {
        const index = link.gpu.submissions.leftAt(i);
        const binding = new Id<Binding>(link.gpu.submissions.valueAt(i));
        submission(link, program, layout, index, binding);
    }
}
