import type { External } from "@program/rows/boundary";
import { valueExecutor } from "../layout/driver.js";
import { Suppliers, type Supplier } from "@program/targets/suppliers";
import { pointer } from "../layout/loan.js";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Fillers } from "@core/bodies/fillers";
import type { Body } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import { ClosureBuild } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { boundReceiver, boundFresh } from "@source/external";
import { argument, buildAt } from "@program/rows/function-source";
import type { OperationRow } from "@core/operations/operation";
import type { ExternalKey } from "@core/storage/key";
import { CaptureSlot, InputSlot, isTemporary, type Slot } from "@core/storage/slot";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindChar, kindBoolean, kindCallable, kindVoid } from "@types/domains/domains";
import type { Link, Links, Providers } from "./links.js";
import type { Layout } from "../layout/layout.js";

export const once = "once(direct)";

// Send and a static lifetime describe a representation. Only this
// particular input's contract can authorize a worker invocation.
export function workerContract(row: External, index: uint32): boolean {
    if (index >= row.signature.inputs.count) {
        return false;
    }
    const rule = row.rules.input(index);
    const executor = rule.executor;
    return (
        executor !== null &&
        executor.fresh &&
        rule.retained &&
        rule.calls.later &&
        rule.calls.foreign &&
        !rule.calls.overlapping
    );
}

// Only this selected call consumes the temporary. The function type
// itself may also have other inhabitants that need a stored handle.
export function callbacks(
    program: Program,
    layout: mut<Layout>,
    providers: Providers,
    rows: List<Link | null>,
    links: Links,
): Refusal | null {
    let inputs = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const link = rowAt(rows, i);
        if (link === null) {
            continue;
        }
        const key = providers.externals.at(i);
        const row = program.external(key);
        for (let j: uint32 = 0; j + 1 < link.count; j += 1) {
            const conversion = links.conversion(link, j);
            const bound = row.rules.input(j).bound;
            const input = program.input(program.at(row.signature.inputs, j));
            const fresh = bound !== null && bound.same(boundFresh);
            if (fresh !== (conversion === "fresh")) {
                return new Refusal(
                    "RUST_LINK",
                    "A fresh region needs a matching native callback",
                    siteOf(program, row.origin),
                );
            }
            if (fresh) {
                layout.environments.token(program.types.parameterType(input.type, 0));
            }
            const job = bound !== null && bound.same(boundReceiver);
            if (job !== (conversion === "job")) {
                return new Refusal(
                    "RUST_LINK",
                    "A bounded job needs the matching native input and receiver region",
                    siteOf(program, row.origin),
                );
            }
            if (job) {
                const token = program.input(program.at(row.signature.inputs, 0));
                layout.environments.token(token.type);
                inputs.insert(key.position, j, 2);
                continue;
            }
            if (conversion !== once && conversion !== "worker" && conversion !== "boxed-once") {
                continue;
            }
            const calls = row.rules.input(j).calls;
            if (
                !input.content.owned() ||
                !program.types.kind(input.type).same(kindCallable) ||
                calls.foreign !== (conversion !== "boxed-once") ||
                calls.overlapping ||
                program.types.parameterCount(input.type) !== 0
            ) {
                return new Refusal(
                    "RUST_LINK",
                    "Expected one owned call with matching thread evidence",
                    siteOf(program, row.origin),
                );
            }
            if (conversion !== once) {
                const form = layout.arrow(program, input.type);
                if (!form.consumes || !program.types.kind(program.types.resultType(input.type)).same(kindVoid)) {
                    return new Refusal(
                        "RUST_LINK",
                        "Expected a consuming action returning void",
                        siteOf(program, row.origin),
                    );
                }
                // The fresh entry and a local retirement both transfer the
                // actual supplier. An unrelated inhabitant of the same type
                // can need a caller at invocation or at release.
                if (form.executor !== null || valueExecutor(layout.selection, input.type)) {
                    inputs.insert(key.position, j, 3);
                }
                if (conversion === "boxed-once") {
                    continue;
                }
                if (
                    !form.sent ||
                    !workerContract(row, j) ||
                    link.count !== 2 ||
                    link.unsafe() ||
                    link.error !== "failure" ||
                    link.waits ||
                    row.rules.effects.needsExecutor
                ) {
                    return new Refusal(
                        "RUST_LINK",
                        "Expected a single consuming Send job with its own execution and failure result",
                        siteOf(program, row.origin),
                    );
                }
                continue;
            }
            inputs.insert(key.position, j, 1);
        }
    }
    if (inputs.count() === 0) {
        return null;
    }
    const suppliers = new Suppliers(program, layout.selection);
    for (let body: uint32 = 0; body < layout.selection.bodies.count; body += 1) {
        if (!layout.selection.index.body(body)) {
            continue;
        }
        const issue = inspect(program, layout, body, inputs, suppliers);
        if (issue !== null) {
            return issue;
        }
    }
    return null;
}

function inspect(
    program: Program,
    layout: mut<Layout>,
    body: uint32,
    inputs: PairIndex,
    suppliers: Suppliers,
): Refusal | null {
    const code: borrow<Verified> = layout.selection.bodies.code(program, body);
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        if (!suppliers.carriesJob(body, slot)) {
            continue;
        }
        layout.environments.jobSlot(body, i);
        const role = code.body.slot(slot).role;
        if (is<CaptureSlot>(role)) {
            layout.environments.scope(body, true);
        }
        if (is<InputSlot>(role)) {
            layout.environments.scope(body, false);
        }
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const row = code.body.row(id);
        const op = row.operation;
        if (!is<Call>(op)) {
            continue;
        }
        const target = layout.selection.index.target(body, id, op);
        if (!is<Id<ExternalKey>>(target)) {
            continue;
        }
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            const mode = inputs.lookup(target.position, i);
            if (mode === null) {
                continue;
            }
            if (mode === 3) {
                const supplies = suppliers.input(program, layout.selection, body, id, i);
                if (supplies === null) {
                    return new Refusal(
                        "RUST_LINK",
                        "Missing supplier for a retained action",
                        siteOf(program, row.origin),
                    );
                }
                const signature = program.external(target).signature;
                const type = program.input(program.at(signature.inputs, i)).type;
                for (let n: uint32 = 0; n < rowCount(supplies); n += 1) {
                    const source = rowAt(supplies, n);
                    if (source.callExecutor || source.endExecutor) {
                        return new Refusal(
                            "RUST_LINK",
                            "A retained action needs its caller",
                            siteOf(program, row.origin),
                        );
                    }
                    layout.environments.retainIndependent(type, source.invocation);
                }
                continue;
            }
            const value = argument(code.body.rows, op, i);
            if (mode === 2) {
                const found = suppliers.resolve(program, layout.selection, body, value);
                if (found !== null) {
                    for (let n: uint32 = 0; n < rowCount(found); n += 1) {
                        register(program, layout, rowAt(found, n), id, i);
                    }
                    continue;
                }
                return new Refusal(
                    "RUST_LINK",
                    "A forwarded bounded job needs its checked supplier at the invocation",
                    siteOf(program, row.origin),
                );
            }
            if (is<Id<Slot>>(value) && isTemporary(code.body.slot(value))) {
                const fillers = new Fillers(code.body);
                const build = fillers.only(value);
                if (is<ClosureBuild>(build) && direct(program, layout, build)) {
                    layout.environments.transfer(body, value.position, layout.selection.bodies.closure(build.body));
                    continue;
                }
            }
            return new Refusal(
                "RUST_LINK",
                "A native one-shot callback needs a direct nonfailing closure with independent scalar captures",
                siteOf(program, row.origin),
            );
        }
    }
    return null;
}

// A named constant can supply a job and an ordinary parameter in one call.
function register(
    program: Program,
    layout: mut<Layout>,
    supplier: Supplier,
    use: Id<OperationRow>,
    input: uint32,
): void {
    const source = supplier.source;
    const value = supplier.value;
    if (!is<Id<OperationRow>>(source)) {
        if (is<Id<Slot>>(value)) {
            return;
        }
        const occurrence = supplier.operation;
        layout.environments.named(
            supplier.body,
            (occurrence ?? use).position,
            occurrence === null ? input : supplier.position,
            value.position,
        );
        return;
    }
    const code: borrow<Verified> = layout.selection.bodies.code(program, supplier.body);
    const build = buildAt(code.body.rows, source);
    const closure = layout.selection.bodies.closure(build.body);
    const body: borrow<Body> = program.closure(build.body).code.body;
    let exclusive = false;
    for (let i: uint32 = 0; i < body.captures.count; i += 1) {
        const slot = body.slot(body.at(body.captures, i));
        if (!pointer(program, slot.type, slot.content, layout)) {
            continue;
        }
        layout.environments.scope(closure, true);
        if (slot.content.mutable()) {
            exclusive = true;
        }
    }
    layout.environments.worker(closure, exclusive);
}

function direct(program: Program, layout: Layout, build: ClosureBuild): boolean {
    const closure = program.closure(build.body);
    const body = layout.selection.bodies.closure(build.body);
    if (!layout.selection.index.body(body) || layout.selection.failures.body(body)) {
        return false;
    }
    if (closure.form.waits || closure.form.yields || !closure.signature.content.owned()) {
        return false;
    }
    const result = program.types.kind(closure.signature.result);
    if (!result.numeric() && !result.same(kindChar) && !result.same(kindBoolean) && !result.same(kindVoid)) {
        return false;
    }
    const code: borrow<Body> = closure.code.body;
    for (let i: uint32 = 0; i < code.captures.count; i += 1) {
        const slot = code.slot(code.at(code.captures, i));
        const kind = program.types.kind(slot.type);
        if (
            !slot.content.owned() ||
            (!kind.numeric() && !kind.same(kindChar) && !kind.same(kindBoolean)) ||
            layout.releasing.has(slot.type)
        ) {
            return false;
        }
    }
    return true;
}
