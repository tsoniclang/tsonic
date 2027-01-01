import { Id } from "../../../src/base/identity/id.js";
import type { Body } from "../../../src/core/bodies/body.js";
import { Call } from "../../../src/core/bodies/expressions.js";
import { ExpressionRef } from "../../../src/core/bodies/structure.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import { type borrow, Error, is, type uint32 } from "../../../src/platform/core.js";
import { rowAt, rowCount } from "../../../src/platform/list.js";
import type { KernelInstance } from "../../../src/program/rows/kernels.js";
import type { Program } from "../../../src/program/rows/program.js";
import {
    Device,
    type Domain,
    Forward,
    Host,
    type Invocation,
    type SelectedBody,
    Submissions,
} from "../../../src/program/targets/control/bodies.js";
import type { Use } from "../../../src/program/targets/control/events.js";
import type { Selection } from "../../../src/program/targets/publication/select.js";
import type { Facts } from "../../../src/program/targets/selection/facts.js";

// A selection number denotes an execution in one domain. The proof can be
// shared by several executions, including additional bound host instances.
export function proofNumber(program: Program, facts: Facts, number: uint32, domain: Domain): uint32 {
    if (is<Device>(domain)) {
        return rowAt(program.kernels.devices, facts.kernels.devices.at(number).position).body;
    }
    const host = facts.kernels.hostInstance(number);
    if (host === null) {
        if (number >= facts.bodies.count) {
            throw new Error("Additional host has no kernel instance");
        }
        return number;
    }
    if (facts.kernels.hostNumber(host) !== number) {
        throw new Error("Kernel host numbering is not reversible");
    }
    return rowAt(program.kernels.hosts, host).body;
}

function matches(value: uint32 | null, expected: uint32): boolean {
    return value !== null && value === expected;
}

function captures(program: Program, facts: Facts, instance: KernelInstance, code: Body, body: SelectedBody): void {
    if (rowCount(body.signature.captures) !== code.captures.count) {
        throw new Error("Changed device capture count");
    }
    for (let i: uint32 = 0; i < code.captures.count; i += 1) {
        const slot = code.at(code.captures, i);
        const ref = rowAt(body.signature.captures, i);
        if (ref.position !== slot.position) {
            throw new Error("Reordered device captures");
        }
        const fixed = program.kernels.fixed(instance.bindings, slot);
        const supplier = body.binding(ref).supplier;
        if (fixed === null) {
            if (supplier !== null) {
                throw new Error("Unexpected device supplier");
            }
            continue;
        }
        if (supplier === null) {
            throw new Error("Missing fixed device supplier");
        }
        const fn = rowAt(program.kernels.functions, fixed);
        const env = rowAt(facts.kernels.environments, supplier.layout);
        const closure = env.closure;
        if (closure === null ? fn.body >= facts.bodies.instances : facts.bodies.closure(closure) !== fn.body) {
            throw new Error("Wrong device closure for the selected layout");
        }
        const proof: borrow<Body> = facts.bodies.code(program, fn.body).body;
        if (rowCount(env.fields) !== proof.captures.count) {
            throw new Error("Changed environment width");
        }
        for (let j: uint32 = 0; j < proof.captures.count; j += 1) {
            const captured = proof.at(proof.captures, j);
            const original = proof.slot(captured);
            const field = rowAt(env.fields, j);
            const nested = program.kernels.fixed(fn.bindings, captured);
            const layout = field.layout;
            if (
                !field.type.same(original.type) ||
                !field.mode.same(original.content) ||
                (nested === null
                    ? layout !== null
                    : layout === null || !matches(facts.kernels.layoutNumber(nested), layout))
            ) {
                throw new Error("Wrong device environment field");
            }
        }
        const destination = supplier.invocation;
        if (destination !== null) {
            const called = rowAt(program.kernels.devices, facts.kernels.devices.at(destination).position);
            if (called.body !== fn.body || called.bindings !== fn.bindings) {
                throw new Error("Wrong device supplier invocation");
            }
        }
    }
}

function calls(facts: Facts, instance: KernelInstance, code: Body, body: SelectedBody): void {
    for (let i: uint32 = 0; i < instance.calls.count(); i += 1) {
        if (instance.calls.rightAt(i) !== 0) {
            continue;
        }
        const operation = new Id<OperationRow>(instance.calls.leftAt(i));
        const occurrence = code.structure().link(operation).point.node;
        if (!is<ExpressionRef>(occurrence)) {
            throw new Error("Kernel call has no expression");
        }
        const expression = body.expression(new ExpressionRef(body.owner, occurrence.position));
        const target = instance.calls.valueAt(i);
        if (is<Device>(body.domain)) {
            if (
                !is<Call<Use, Invocation>>(expression.kind) ||
                !matches(expression.kind.target.device, facts.kernels.deviceNumber(target))
            ) {
                throw new Error("Wrong device call destination");
            }
        } else {
            if (
                expression.kernel === null ||
                !is<Forward>(expression.kernel) ||
                expression.kernel.number !== facts.kernels.hostNumber(target)
            ) {
                throw new Error("Wrong bound host destination");
            }
        }
    }
}

export function checkKernelBody(program: Program, facts: Facts, code: Body, body: SelectedBody): void {
    if (is<Device>(body.domain)) {
        const instance = rowAt(program.kernels.devices, facts.kernels.devices.at(body.number).position);
        captures(program, facts, instance, code, body);
        calls(facts, instance, code, body);
    } else {
        const index = facts.kernels.hostInstance(body.number);
        if (index !== null) {
            calls(facts, rowAt(program.kernels.hosts, index), code, body);
        }
    }
}

export function checkLaunches(program: Program, selected: Selection): void {
    const facts: borrow<Facts> = selected.facts;
    for (let i: uint32 = 0; i < facts.kernels.hosts.count(); i += 1) {
        const host = facts.kernels.hosts.at(i).position;
        const number = facts.kernels.hostNumber(host);
        if (
            !matches(facts.kernels.hostInstance(number), host) ||
            (number < facts.bodies.count
                ? !facts.index.body(number)
                : number >= facts.bodies.count + facts.kernels.additionalHosts())
        ) {
            throw new Error("Selected kernel host omitted from coverage");
        }
    }
    for (let i: uint32 = 0; i < facts.kernels.launches.count(); i += 1) {
        const launch = rowAt(program.kernels.launches, facts.kernels.launches.at(i).position);
        const body = selected.body(facts.kernels.hostNumber(launch.host), new Host());
        const instance = rowAt(program.kernels.hosts, launch.host);
        const proof: borrow<Body> = facts.bodies.code(program, instance.body).body;
        const point = proof.structure().link(launch.operation).point;
        const node = point.node;
        if (!is<ExpressionRef>(node)) {
            throw new Error("Launch has no submitting expression");
        }
        const expression = body.expression(new ExpressionRef(body.owner, node.position));
        if (
            !is<Call<Use, Invocation>>(expression.kind) ||
            expression.kind.invoke.phase !== point.phase ||
            expression.kernel === null ||
            !is<Submissions>(expression.kernel) ||
            rowCount(expression.kernel.launches) !== rowCount(expression.kind.inputs) ||
            !matches(rowAt(expression.kernel.launches, launch.input), i)
        ) {
            throw new Error("Launch lost its exact call or formal position");
        }
        if (facts.kernels.devices.at(facts.kernels.deviceNumber(launch.entry)).position !== launch.entry) {
            throw new Error("Missing submitted device");
        }
    }
}
