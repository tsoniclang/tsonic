// LLD 10. Match each reached external and callback once before emission.
import { Id } from "@base/identity/id";
import type { ExternalId, ExternalKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { Supply } from "@program/targets/supply";
import { kindAsyncSequence, kindCallable } from "@types/domains/domains";
import { Word } from "@types/rows/carrier";
import { rawPointer } from "../layout/class.js";
import type { TypeRow } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";
import type { OutputOrder } from "./exports.js";
import { Edge, FunctionLinks, type SuppliedLinks } from "./links.js";

function bindCallbacks(
    program: Program,
    id: ExternalId,
    origin: Origin,
    supplied: SuppliedLinks,
    found: uint32,
    result: mut<FunctionLinks>,
): Refusal | null {
    const inputs = program.external(id).signature.inputs;
    for (let i: uint32 = 0; i < rowCount(supplied.bounds); i += 1) {
        const bound = rowAt(supplied.bounds, i);
        if (bound.row !== found) {
            continue;
        }
        if (bound.input >= inputs.count) {
            return new Refusal("MOJO_LINK", "Missing callback input", siteOf(program, origin));
        }
        const input = program.input(program.at(inputs, bound.input));
        if (!program.types.kind(input.type).same(kindCallable)) {
            return new Refusal("MOJO_LINK", "Expected a function input", siteOf(program, origin));
        }
        if (program.external(id).rules.effects.device !== null) {
            if (result.deviceBound(id, bound.input, bound.trait)) {
                continue;
            }
            return new Refusal("MOJO_LINK", "Duplicate device callback input", siteOf(program, origin));
        }
        // Executor callbacks consume their own closed operation through
        // Entry or Transfer. They never use the general Callback table.
        if (program.external(id).rules.input(bound.input).executor !== null) {
            continue;
        }
        const name = concat("Edge_", decimal(rowCount(result.edges) + 1));
        const edge = new Edge(input.type.position, bound.trait, input.content.owned(), name);
        if (!result.bind(id, bound.input, edge)) {
            return new Refusal("MOJO_LINK", "Duplicate native callback input", siteOf(program, origin));
        }
    }
    if (result.missingDeviceCallback(program, id)) {
        return new Refusal("MOJO_LINK", "Missing device callback trait", siteOf(program, origin));
    }
    return null;
}

// LLD 10 §2. Closed rows already include aliases and substitutions.
// A word needs a native representation even when nobody calls load.
function unsupportedWord(program: Program): Refusal | null {
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.at(type).open) {
            continue;
        }
        const carrier = program.types.carrier(type);
        if (carrier === null || !is<Word>(carrier.kind)) {
            continue;
        }
        const layout = program.classLayout(carrier.element);
        if (layout !== null && rawPointer(layout)) {
            return new Refusal(
                "MOJO_WORD",
                "Mojo has no native atomic instruction for a raw pointer. Keep an index or a number in the word.",
                siteOf(program, layout.origin),
            );
        }
    }
    return null;
}

// Preserve the order of first use across class and function bindings.
export function selectLinks(program: Program, order: OutputOrder, supplied: SuppliedLinks): FunctionLinks | Refusal {
    const unsupported = unsupportedWord(program);
    if (unsupported !== null) {
        return unsupported;
    }
    const supply = new Supply(program, order.externals, supplied.ids);
    let result = new FunctionLinks(program, supplied);
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < order.providers.count(); i += 1) {
        const use = rowAt(order.selection.demand, order.providers.at(i));
        const key = use.subject;
        if (is<Id<TypeRow>>(key)) {
            const problem = result.selectType(program, supplied, key);
            if (problem !== null) {
                return new Refusal("MOJO_LINK", problem, siteOf(program, use.origin));
            }
            continue;
        }
        const position = next;
        next += 1;
        const id: Id<ExternalKey> = order.externals.at(position);
        const rules = program.external(id).rules.id;
        const found = supply.at(position);
        const effects = program.external(id).rules.effects;
        if (effects.foreign !== null || effects.runtime !== null) {
            const role = effects.runtime;
            const driver = order.selection.driver;
            const selected = driver.host !== null || driver.claim !== null;
            if (
                !selected &&
                role !== null &&
                (role === "failure.host" || role === "failure.detail" || role === "failure.claim") &&
                order.selection.providers.count() === 0
            ) {
                return new Refusal(
                    "MOJO_LINK",
                    "A host failure needs the selected report factory",
                    siteOf(program, use.origin),
                );
            }
            if (found !== null) {
                return new Refusal("MOJO_LINK", concat("Two links for ", rules), siteOf(program, use.origin));
            }
            const problem = result.special(program, id, supplied);
            if (problem !== null) {
                return new Refusal("MOJO_LINK", problem, siteOf(program, use.origin));
            }
            continue;
        }
        if (found === null) {
            return new Refusal("MOJO_LINK", concat("No link for ", rules), siteOf(program, use.origin));
        }
        if (supply.repeated(position)) {
            return new Refusal("MOJO_LINK", concat("Two links for ", rules), siteOf(program, use.origin));
        }
        if (program.types.kind(program.external(id).signature.result).same(kindAsyncSequence)) {
            return new Refusal(
                "MOJO_LINK",
                "A native AsyncSequence result needs a pending item and a close protocol",
                siteOf(program, use.origin),
            );
        }
        if (!supplied.compatible(found, program.external(id))) {
            return new Refusal(
                "MOJO_LINK",
                "The checked input grant and the native signature disagree",
                siteOf(program, use.origin),
            );
        }
        result.add(id, rowAt(supplied.rows, found));
        if (!result.parameters(program, id, supplied, found)) {
            return new Refusal("MOJO_LINK", "Missing explicit native parameter", siteOf(program, use.origin));
        }
        const issue = bindCallbacks(program, id, use.origin, supplied, found, result);
        if (issue !== null) {
            return issue;
        }
    }
    return move(result);
}
