import type { External } from "@program/rows/boundary";
import { valueExecutor } from "../layout/driver.js";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { boundReceiver, boundFresh } from "@source/external";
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
            const form = layout.arrow(program, input.type);
            if (conversion === once && !form.plain) {
                return new Refusal(
                    "RUST_LINK",
                    "This native closure returns no failure, and the action can fail",
                    siteOf(program, row.origin),
                );
            }
            if (conversion !== once) {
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
                    layout.environments.retainIndependent(input.type);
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
        }
    }
    return null;
}
