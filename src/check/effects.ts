import type { Family } from "../binding/links.js";
import type { ExternalContract } from "../model/external.js";
import type { Headers } from "../signatures/headers.js";
import type { NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { View } from "./dependencies.js";
import type { Initialization } from "./initialization.js";
import { type Action, selectedSignature } from "./operations.js";
import type { Place, PlaceId } from "./places.js";
import type { Methods, ViableCandidates } from "./selection.js";

class Write implements ImplicitlyCopyable {
    private readonly level: uint32;

    constructor(level: uint32) {
        if (level > 2) throw new Error("Unknown mutation");
        this.level = level;
    }

    changes(): boolean { return this.level !== 0; }
    whole(): boolean { return this.level === 2; }
    exceeds(other: Write): boolean { return this.level > other.level; }
}

const read = new Write(0);
const payload = new Write(1);
const whole = new Write(2);

class Effects {
    readonly place: PlaceId;
    common: Write;
    possible: Write;

    constructor(place: PlaceId) {
        this.common = whole;
        this.possible = read;
        this.place = place;
    }

    include(this: mut<Effects>, write: Write): void {
        if (this.common.exceeds(write)) this.common = write;
        if (write.exceeds(this.possible)) this.possible = write;
    }

    varies(): boolean { return this.possible.exceeds(this.common); }
}

class ChoiceEffect implements ImplicitlyCopyable {
    private readonly state: uint32;

    constructor(state: uint32) {
        if (state > 2) throw new Error("Unknown choice effect");
        this.state = state;
    }

    deferred(): boolean { return this.state !== 0; }
    conditionalExit(): boolean { return this.state === 2; }
}

export const knownEffects = new ChoiceEffect(0);
const pendingWrite = new ChoiceEffect(1);
const pendingExit = new ChoiceEffect(2);

function mutation(types: Types, signature: TypeId, slot: uint32, place: Place,
    contract: ExternalContract | null, failure: boolean): Write {
    if (types.parameterAccess(signature, slot) !== "MutArgument") return read;
    if (contract !== null) {
        const parameter = contract.parameter(slot);
        const writes = failure ? parameter.failureWrite() : parameter.normalWrite();
        if (writes === "None") return read;
        if (writes === "Contents") return payload;
    }
    return place.storage.index() === types.parameterType(signature, slot).index() ? whole : payload;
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
    const contract = action.kind === "ExternalCall" ? headers.external.selected(syntax, action.target.declaration) : null;
    for (let slot: uint32 = 0; slot < types.parameterCount(signature); slot += 1) {
        if (types.parameterAccess(signature, slot) !== "MutArgument") continue;
        const argument = builder.action(syntax.ungroup(syntax.argument(node, slot)));
        const place = writes.locate(syntax, owner, argument);
        if (place === null) continue;
        const mode = mutation(types, signature, slot, place, contract, failure);
        if (mode.changes() && !writes.invalidate(place, mode.whole(), syntax.span(node), reports, null)) return false;
    }
    return true;
}

export function applyAlternatives(syntax: Syntax, builder: BodyBuilder, owner: NodeId, writes: mut<Initialization>,
    node: NodeId, action: Action, family: Methods | Family | null, candidates: ViableCandidates, headers: Headers,
    reports: mut<Reports>): ChoiceEffect | null {
    const types = headers.types();
    if (family === null) throw new Error("Missing overload family");
    if (!writes.hasIteration()) throw new Error("Unbound selection dependencies");
    const site = syntax.span(node);
    let inputs = createList<View>();
    let effects = createList<Effects>();
    if (!reports.admitWork("flow", candidates.count(), site)) return null;
    let stops = false;
    let continues = false;
    for (let index: uint32 = 0; index < candidates.count(); index += 1) {
        if (types.kind(types.resultType(candidates.signature(index))) === "Never") stops = true;
        else continues = true;
    }
    if (!continues) return knownEffects;
    let varies = false;
    if (family.kind === "Methods" && action.kind === "MethodCall") {
        const receiver = writes.locate(syntax, owner, builder.action(syntax.ungroup(action.target.base)));
        if (receiver !== null) {
            let effect = new Effects(receiver.id);
            if (!reports.admitWork("flow", candidates.count(), site)) return null;
            for (let index: uint32 = 0; index < candidates.count(); index += 1) {
                if (types.kind(types.resultType(candidates.signature(index))) === "Never") continue;
                const method = family.method(candidates.position(index));
                effect.include(method.access === "Mut" ? payload : read);
            }
            varies = effect.varies();
            appendRow(effects, effect);
        }
    }
    for (let slot: uint32 = 0; slot < syntax.argumentCount(node); slot += 1) {
        if (!reports.admitWork("flow", candidates.count(), site)) return null;
        const argument = syntax.ungroup(syntax.argument(node, slot));
        const place = writes.locate(syntax, owner, builder.action(argument));
        if (place === null) continue;
        let effect = new Effects(place.id);
        const domain = types.parameterType(candidates.signature(0), slot);
        let distinct = false;
        for (let index: uint32 = 0; index < candidates.count(); index += 1) {
            const signature = candidates.signature(index);
            const formal = types.parameterType(signature, slot);
            if (domain.index() !== formal.index()) distinct = true;
            if (types.kind(types.resultType(signature)) === "Never") continue;
            const contract = headers.external.contract(syntax, family.at(candidates.position(index)));
            effect.include(mutation(types, signature, slot, place, contract, false));
        }
        if (distinct) {
            const input = writes.iterationRead(argument);
            if (input !== null) appendRow(inputs, input);
        }
        if (effect.varies()) varies = true;
        if (effect.possible.changes()) appendRow(effects, effect);
    }
    if ((!varies && !stops) || rowCount(inputs) === 0) return knownEffects;
    const source = writes.deferChoice(node, site, inputs);
    for (let index: uint32 = 0; index < rowCount(effects); index += 1) {
        const effect = rowAt(effects, index);
        const place = writes.placeTable().at(effect.place);
        if (effect.common.changes() && !writes.invalidate(place, effect.common.whole(), site, reports, null)) return null;
        if (effect.varies() && !writes.invalidate(place, effect.possible.whole(), site, reports, source)) return null;
    }
    if (!stops) return pendingWrite;
    writes.conditional(source);
    return pendingExit;
}
