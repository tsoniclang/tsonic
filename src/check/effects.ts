import type { Family } from "../binding/links.js";
import type { ExternalContract } from "../model/external.js";
import type { Headers } from "../signatures/headers.js";
import type { NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { View } from "./dependencies.js";
import type { Candidate } from "./inference.js";
import type { Initialization } from "./initialization.js";
import { type Action, selectedSignature } from "./operations.js";
import type { Place } from "./places.js";
import type { Methods } from "./selection.js";

type Write = "Read" | "Payload" | "Whole";

class Effects {
    readonly place: Place;
    common: Write;
    possible: Write;

    constructor(place: Place) {
        this.common = "Whole";
        this.possible = "Read";
        this.place = place;
    }

    include(this: mut<Effects>, write: Write): void {
        if (write === "Read" || this.common === "Whole") this.common = write;
        if (write === "Whole" || this.possible === "Read") this.possible = write;
    }
}

function mutation(types: Types, signature: TypeId, slot: uint32, place: Place,
    contract: ExternalContract | null, failure: boolean): Write {
    if (types.parameterAccess(signature, slot) !== "MutArgument") return "Read";
    if (contract !== null) {
        const parameter = contract.parameter(slot);
        const writes = failure ? parameter.failureWrite() : parameter.normalWrite();
        if (writes === "None") return "Read";
        if (writes === "Contents") return "Payload";
    }
    return place.storage.index() === types.parameterType(signature, slot).index() ? "Whole" : "Payload";
}

export function forgetReplacements(syntax: Syntax, headers: Headers, builder: BodyBuilder, owner: NodeId,
    writes: mut<Initialization>, node: NodeId, action: Action, reports: mut<Reports>,
    failure: boolean): boolean {
    const types = headers.types();
    const signature = selectedSignature(action);
    if (action.kind === "OperatorUpdate") {
        const left = builder.action(syntax.ungroup(syntax.child(node, 0)));
        return writes.invalidate(writes.locate(syntax, owner, left), false, syntax.span(node), reports, null);
    }
    if (action.kind === "MethodCall" && action.target.access === "Mut") {
        const base = builder.action(syntax.ungroup(action.target.base));
        const receiver = writes.locate(syntax, owner, base);
        if (!writes.invalidate(receiver, false, syntax.span(node), reports, null)) return false;
    }
    if (signature === null || !types.hasMutableInput(signature)) return true;
    if (!reports.admitWork("flow", types.parameterCount(signature), syntax.span(node))) return false;
    for (let slot: uint32 = 0; slot < types.parameterCount(signature); slot += 1) {
        if (types.parameterAccess(signature, slot) !== "MutArgument") continue;
        const argument = builder.action(syntax.ungroup(syntax.argument(node, slot)));
        const place = writes.locate(syntax, owner, argument);
        if (place === null) continue;
        const mode = mutation(types, signature, slot, place, action.kind === "ExternalCall" ? action.contract : null, failure);
        if (mode !== "Read" && !writes.invalidate(place, mode === "Whole", syntax.span(node), reports, null)) return false;
    }
    return true;
}

export function applyAlternatives(syntax: Syntax, builder: BodyBuilder, owner: NodeId, writes: mut<Initialization>,
    node: NodeId, action: Action, family: Methods | Family | null, candidates: List<Candidate>, headers: Headers,
    reports: mut<Reports>): "Known" | "PendingWrite" | "PendingExit" | null {
    const types = headers.types();
    if (family === null) throw new Error("Missing overload family");
    const dependencies = writes.choices();
    if (!writes.hasIteration() || dependencies === null) throw new Error("Unbound selection dependencies");
    const site = syntax.span(node);
    let inputs = createList<View>();
    let effects = createList<Effects>();
    if (!reports.admitWork("flow", rowCount(candidates), site)) return null;
    let stops = false;
    let continues = false;
    for (let index: uint32 = 0; index < rowCount(candidates); index += 1) {
        if (types.kind(types.resultType(rowAt(candidates, index).signature)) === "Never") stops = true;
        else continues = true;
    }
    if (!continues) return "Known";
    let varies = false;
    if (family.kind === "Methods" && action.kind === "MethodCall") {
        const receiver = writes.locate(syntax, owner, builder.action(syntax.ungroup(action.target.base)));
        if (receiver !== null) {
            const effect = new Effects(receiver);
            if (!reports.admitWork("flow", rowCount(candidates), site)) return null;
            for (let index: uint32 = 0; index < rowCount(candidates); index += 1) {
                if (types.kind(types.resultType(rowAt(candidates, index).signature)) === "Never") continue;
                const method = family.method(rowAt(candidates, index).position);
                effect.include(method.access === "Mut" ? "Payload" : "Read");
            }
            varies = effect.common !== effect.possible;
            appendRow(effects, effect);
        }
    }
    for (let slot: uint32 = 0; slot < syntax.argumentCount(node); slot += 1) {
        if (!reports.admitWork("flow", rowCount(candidates), site)) return null;
        const argument = syntax.ungroup(syntax.argument(node, slot));
        const place = writes.locate(syntax, owner, builder.action(argument));
        if (place === null) continue;
        const effect = new Effects(place);
        const domain = types.parameterType(rowAt(candidates, 0).signature, slot);
        let distinct = false;
        for (let index: uint32 = 0; index < rowCount(candidates); index += 1) {
            const signature = rowAt(candidates, index).signature;
            const formal = types.parameterType(signature, slot);
            if (domain.index() !== formal.index()) distinct = true;
            if (types.kind(types.resultType(signature)) === "Never") continue;
            const contract = headers.external.contract(syntax, family.at(rowAt(candidates, index).position));
            effect.include(mutation(types, signature, slot, place, contract, false));
        }
        if (distinct) {
            const read = writes.iterationRead(argument);
            if (read !== null) appendRow(inputs, read);
        }
        if (effect.common !== effect.possible) varies = true;
        if (effect.possible !== "Read") appendRow(effects, effect);
    }
    if ((!varies && !stops) || rowCount(inputs) === 0) return "Known";
    const source = dependencies.defer(node, site, inputs);
    for (let index: uint32 = 0; index < rowCount(effects); index += 1) {
        const effect = rowAt(effects, index);
        if (effect.common !== "Read" && !writes.invalidate(effect.place, effect.common === "Whole", site, reports, null)) return null;
        if (effect.common !== effect.possible && !writes.invalidate(effect.place, effect.possible === "Whole",
            site, reports, source)) return null;
    }
    if (!stops) return "PendingWrite";
    writes.conditional(source);
    return "PendingExit";
}
