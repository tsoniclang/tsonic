import type { NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { View } from "./dependencies.js";
import type { Candidate } from "./inference.js";
import type { Initialization } from "./initialization.js";
import type { Action } from "./operations.js";
import type { Place } from "./places.js";
import type { Methods } from "./selection.js";

type Write = "Read" | "Payload" | "Whole";

class Effects {
    readonly place: Place;
    common: Write = "Whole";
    possible: Write = "Read";

    constructor(place: Place) { this.place = place; }

    include(this: mut<Effects>, write: Write): void {
        if (write === "Read" || this.common === "Whole") this.common = write;
        if (write === "Whole" || this.possible === "Read") this.possible = write;
    }
}

export function applyAlternatives(syntax: Syntax, builder: BodyBuilder, owner: NodeId, writes: mut<Initialization>,
    node: NodeId, action: Action, methods: Methods | null, candidates: List<Candidate>, types: Types,
    reports: mut<Reports>): "Known" | "PendingWrite" | "PendingExit" | null {
    const iteration = writes.iteration();
    const dependencies = writes.choices();
    if (iteration === null || dependencies === null) throw new Error("Unbound selection dependencies");
    const site = syntax.span(node);
    const inputs = new List<View>();
    const effects = new List<Effects>();
    if (!reports.admitWork("flow", candidates.count(), site)) return null;
    let stops = false;
    let continues = false;
    for (let index: uint32 = 0; index < candidates.count(); index += 1) {
        if (types.kind(types.resultType(candidates.at(index).signature)) === "Never") stops = true;
        else continues = true;
    }
    if (!continues) return "Known";
    let varies = false;
    if (methods !== null && action.kind === "MethodCall") {
        const receiver = writes.locate(syntax, owner, builder.action(syntax.ungroup(action.target.base)));
        if (receiver !== null) {
            const effect = new Effects(receiver);
            if (!reports.admitWork("flow", candidates.count(), site)) return null;
            for (let index: uint32 = 0; index < candidates.count(); index += 1) {
                if (types.kind(types.resultType(candidates.at(index).signature)) === "Never") continue;
                const method = methods.method(candidates.at(index).position);
                effect.include(method.access === "Mut" ? "Payload" : "Read");
            }
            varies = effect.common !== effect.possible;
            effects.append(effect);
        }
    }
    for (let slot: uint32 = 0; slot < syntax.argumentCount(node); slot += 1) {
        if (!reports.admitWork("flow", candidates.count(), site)) return null;
        const argument = syntax.ungroup(syntax.argument(node, slot));
        const place = writes.locate(syntax, owner, builder.action(argument));
        if (place === null) continue;
        const effect = new Effects(place);
        const domain = types.parameterType(candidates.at(0).signature, slot);
        let distinct = false;
        for (let index: uint32 = 0; index < candidates.count(); index += 1) {
            const signature = candidates.at(index).signature;
            const formal = types.parameterType(signature, slot);
            if (domain.index() !== formal.index()) distinct = true;
            if (types.kind(types.resultType(signature)) === "Never") continue;
            effect.include(types.parameterAccess(signature, slot) !== "MutArgument"
                ? "Read" : place.storage.index() === formal.index() ? "Whole" : "Payload");
        }
        if (distinct) {
            const read = iteration.read(argument);
            if (read !== null) inputs.append(read);
        }
        if (effect.common !== effect.possible) varies = true;
        if (effect.possible !== "Read") effects.append(effect);
    }
    if ((!varies && !stops) || inputs.count() === 0) return "Known";
    const source = dependencies.defer(node, site, inputs);
    for (let index: uint32 = 0; index < effects.count(); index += 1) {
        const effect = effects.at(index);
        if (effect.common !== "Read" && !writes.invalidate(effect.place, effect.common === "Whole", site, reports)) return null;
        if (effect.common !== effect.possible && !writes.invalidate(effect.place, effect.possible === "Whole",
            site, reports, source)) return null;
    }
    if (!stops) return "PendingWrite";
    writes.conditional(source);
    return "PendingExit";
}
