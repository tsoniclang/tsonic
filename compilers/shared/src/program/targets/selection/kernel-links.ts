import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Body } from "../../../core/bodies/body.js";
import { DeviceSupplier, type SelectedKernels } from "./demand.js";
import { Call as Invocation, FunctionValue, type ExpressionKind } from "../../../core/bodies/expressions.js";
import type { Child, OpenScalar, OpenQuotation, Pause } from "../../../core/bodies/links.js";
import { ExpressionRef, samePoint } from "../../../core/bodies/structure.js";
import { Call, type Target } from "../../../core/operations/call.js";
import type { OperationRow } from "../../../core/operations/operation.js";
import { ClosureBuild } from "../../../core/operations/build.js";
import type { SlotId } from "../../../core/storage/slot.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { kindCallable } from "../../../types/domains/domains.js";
import type { KernelInstance } from "../../rows/kernels.js";
import { type Program, siteOf } from "../../rows/program.js";
import { type Facts, SelectionIssue } from "./facts.js";

// The same proof body can occur repeatedly. Each pair starts with the
// selected instance number, never the number of its proof body.
class Links {
    forwards: PairIndex;
    calls: PairIndex;
    launches: PairIndex;
    bindings: PairIndex;
    layouts: PairIndex;
    suppliers: List<DeviceSupplier>;

    constructor() {
        this.forwards = new PairIndex();
        this.calls = new PairIndex();
        this.launches = new PairIndex();
        this.bindings = new PairIndex();
        this.layouts = new PairIndex();
        this.suppliers = createList<DeviceSupplier>();
    }

    hosts(this: mut<Links>, program: Program, facts: Facts): SelectionIssue | null {
        const selected: borrow<SelectedKernels> = facts.kernels;
        for (let i: uint32 = 0; i < selected.hosts.count(); i += 1) {
            const index = selected.hosts.at(i).position;
            const number = selected.hostNumber(index);
            const instance = rowAt(program.kernels.hosts, index);
            const body: borrow<Body> = facts.bodies.code(program, instance.body).body;
            const tree = body.structure();
            for (let j: uint32 = 0; j < instance.calls.count(); j += 1) {
                const op = new Id<OperationRow>(instance.calls.leftAt(j));
                const child = instance.calls.valueAt(j);
                const at = tree.link(op).point;
                const node = at.node;
                if (!is<ExpressionRef>(node) || !selected.includesHost(child) || instance.calls.rightAt(j) !== 0) {
                    return new SelectionIssue(
                        null,
                        "Unresolved kernel helper",
                        siteOf(program, body.row(op).origin),
                        null,
                    );
                }
                const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenQuotation | OpenScalar> = rowAt(
                    tree.expressions,
                    node.position,
                ).kind;
                if (
                    !(is<Invocation<Child, Target>>(kind) && kind.invoke.phase === at.phase) &&
                    !is<FunctionValue<Child>>(kind)
                ) {
                    return new SelectionIssue(
                        null,
                        "Kernel helper at the wrong occurrence",
                        siteOf(program, body.row(op).origin),
                        null,
                    );
                }
                const destination = selected.hostNumber(child);
                const previous = this.forwards.insert(number, node.position, destination);
                if (previous !== null && previous !== destination) {
                    return new SelectionIssue(
                        null,
                        "Conflicting kernel helpers",
                        siteOf(program, body.row(op).origin),
                        null,
                    );
                }
            }
        }
        for (let i: uint32 = 0; i < selected.launches.count(); i += 1) {
            const launch = rowAt(program.kernels.launches, selected.launches.at(i).position);
            const number = selected.hostNumber(launch.host);
            const instance = rowAt(program.kernels.hosts, launch.host);
            const body: borrow<Body> = facts.bodies.code(program, instance.body).body;
            const tree = body.structure();
            const at = tree.link(launch.operation).point;
            const node = at.node;
            const row = body.row(launch.operation);
            const call = row.operation;
            const site = siteOf(program, row.origin);
            if (!is<ExpressionRef>(node) || !is<Call>(call) || this.forwards.lookup(number, node.position) !== null) {
                return new SelectionIssue(null, "A submission needs its own call", site, null);
            }
            const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenQuotation | OpenScalar> = rowAt(
                tree.expressions,
                node.position,
            ).kind;
            if (
                !is<Invocation<Child, Target>>(kind) ||
                kind.invoke.phase !== at.phase ||
                launch.input >= call.inputs.count ||
                (kind.receiver !== null && launch.input === 0)
            ) {
                return new SelectionIssue(null, "Missing kernel input", site, null);
            }
            const next = this.calls.count();
            const key = this.calls.insert(number, node.position, next) ?? next;
            if (this.launches.insert(key, launch.input, i) !== null) {
                return new SelectionIssue(null, "Conflicting kernel submissions", site, null);
            }
        }
        return null;
    }

    devices(this: mut<Links>, program: Program, facts: Facts): SelectionIssue | null {
        const selected: borrow<SelectedKernels> = facts.kernels;
        let environments = new PairIndex();
        let destinations = new PairIndex();
        for (let i: uint32 = 0; i < selected.devices.count(); i += 1) {
            const instance = rowAt(program.kernels.devices, selected.devices.at(i).position);
            const next = environments.count();
            const context = environments.insert(instance.body, instance.bindings, next) ?? next;
            if (destinations.insert(context, method(instance), i) !== null) {
                const body = facts.bodies.code(program, instance.body).body.structure();
                const site = siteOf(program, rowAt(body.statements, body.root.position).site.origin);
                return new SelectionIssue(null, "Conflicting device bindings", site, null);
            }
        }
        for (let i: uint32 = 0; i < selected.devices.count(); i += 1) {
            const instance = rowAt(program.kernels.devices, selected.devices.at(i).position);
            const code = facts.bodies.code(program, instance.body);
            const body: borrow<Body> = code.body;
            let direct = new PairIndex();
            for (let j: uint32 = 0; j < instance.calls.count(); j += 1) {
                if (instance.calls.rightAt(j) !== 0) {
                    continue;
                }
                const op = instance.calls.leftAt(j);
                const fixed = instance.functions.lookup(op, 0);
                if (fixed === null) {
                    continue;
                }
                const target = selected.deviceNumber(instance.calls.valueAt(j));
                const previous = direct.insert(fixed, 0, target);
                if (previous !== null && previous !== target) {
                    const site = siteOf(program, body.row(new Id<OperationRow>(op)).origin);
                    return new SelectionIssue(null, "Conflicting device destinations", site, null);
                }
            }
            const tree = body.structure();
            const site = siteOf(program, rowAt(tree.statements, tree.root.position).site.origin);
            for (let j: uint32 = 0; j < body.captures.count; j += 1) {
                const slot = body.at(body.captures, j);
                if (program.types.kind(body.slot(slot).type).same(kindCallable)) {
                    const fixed = program.kernels.fixed(instance.bindings, slot);
                    const value = instance.values.lookup(slot.position, 0);
                    if (fixed === null || value === null || value !== fixed) {
                        return new SelectionIssue(null, "Unresolved device capture", site, null);
                    }
                }
            }
            for (let j: uint32 = 0; j < instance.values.count(); j += 1) {
                const fixed = instance.values.valueAt(j);
                const fn = rowAt(program.kernels.functions, fixed);
                const context = environments.lookup(fn.body, fn.bindings);
                const number = context === null ? null : destinations.lookup(context, method(instance));
                const called = direct.lookup(fixed, 0);
                const layout = selected.layoutNumber(fixed);
                if (layout === null || (called !== null && (number === null || called !== number))) {
                    return new SelectionIssue(null, "Unresolved device function binding", site, null);
                }
                this.bindings.insert(i, instance.values.leftAt(j), rowCount(this.suppliers));
                appendRow(this.suppliers, new DeviceSupplier(layout, number));
            }
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const row = body.row(id);
                const build = row.operation;
                if (!is<ClosureBuild>(build)) {
                    continue;
                }
                const fixed = instance.functions.lookup(id.position, 0);
                const point = tree.link(id).point;
                const node = point.node;
                const value = instance.values.lookup(build.result.position, 0);
                if (is<ExpressionRef>(node) && fixed !== null && value !== null && value === fixed) {
                    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenQuotation | OpenScalar> = rowAt(
                        tree.expressions,
                        node.position,
                    ).kind;
                    const layout = selected.layoutNumber(fixed);
                    if (is<FunctionValue<Child>>(kind) && samePoint(kind.complete, point) && layout !== null) {
                        const previous = this.layouts.insert(i, node.position, layout);
                        if (previous === null || previous === layout) {
                            continue;
                        }
                    }
                }
                return new SelectionIssue(
                    null,
                    "Unresolved device function construction",
                    siteOf(program, row.origin),
                    null,
                );
            }
        }
        return null;
    }
}

function method(instance: KernelInstance): uint32 {
    const site = instance.methodSite;
    return site === null ? 0 : site.node.position + 1;
}

export class KernelLinks {
    readonly issue: SelectionIssue | null;
    private readonly links: Links;

    constructor(program: Program, facts: Facts) {
        let links = new Links();
        const issue = links.hosts(program, facts);
        this.issue = issue === null ? links.devices(program, facts) : issue;
        this.links = move(links);
    }

    forward(host: uint32, expression: uint32): uint32 | null {
        return this.links.forwards.lookup(host, expression);
    }

    submits(host: uint32, expression: uint32): boolean {
        return this.links.calls.lookup(host, expression) !== null;
    }

    launch(host: uint32, expression: uint32, input: uint32): uint32 | null {
        const call = this.links.calls.lookup(host, expression);
        return call === null ? null : this.links.launches.lookup(call, input);
    }

    layout(device: uint32, expression: uint32): uint32 | null {
        return this.links.layouts.lookup(device, expression);
    }

    supplier(device: uint32, slot: SlotId): DeviceSupplier | null {
        const position = this.links.bindings.lookup(device, slot.position);
        return position === null ? null : rowAt(this.links.suppliers, position);
    }
}
