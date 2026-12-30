import { numericChoices } from "../../types/formation/scalar-choices.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindUnion } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeList, TypeRow } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import { Equations, Slots, type InputEquation } from "./equations.js";
import { fitNumber, Unfit } from "../values/literals.js";

// What an equation with a union leaves for a bare parameter.
export class Remainder {
    readonly site: NodeId;
    readonly rest: TypeList;
    // The solution with what the members say, or null if they say nothing.
    slots: Slots | null;
    // The parameter that gets the rest, if there is only one and no other member could take it.
    readonly open: uint32 | null;
    // No bare parameter is without a type, and no other member is undecided.
    readonly settled: boolean;

    constructor(
        site: NodeId,
        rest: owned<TypeList>,
        slots: owned<Slots | null>,
        open: uint32 | null,
        settled: boolean,
    ) {
        this.site = site;
        this.rest = move(rest);
        this.slots = move(slots);
        this.open = open;
        this.settled = settled;
    }
}

function members(types: Types, type: TypeId): TypeList {
    let result = new IdList<TypeRow>();
    if (!types.kind(type).same(kindUnion)) {
        result.append(type);
    } else {
        for (let i: uint32 = 0; i < types.alternativeCount(type); i += 1) {
            result.append(types.alternative(type, i));
        }
    }
    return move(result);
}

// The members of the argument that no member of the parameter has taken.
class Rest {
    types: TypeList;

    constructor(types: owned<TypeList>) {
        this.types = move(types);
    }

    left(this: owned<Rest>): TypeList {
        const empty = new IdList<TypeRow>();
        const types = move(this.types);
        this.types = move(empty);
        return move(types);
    }

    take(this: mut<Rest>, position: uint32): void {
        let left = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            if (i !== position) {
                left.append(this.types.at(i));
            }
        }
        this.types = move(left);
    }

    takeSame(this: mut<Rest>, type: TypeId): void {
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            if (!this.types.at(i).same(type)) {
                continue;
            }
            this.take(i);
            return;
        }
    }
}

// The members of a parameter that have a constructor around a type parameter.
class Built {
    private readonly equation: InputEquation;
    private patterns: TypeList;
    private taken: PairIndex;
    // The bare parameters among the members, and those that have taken their type away.
    private names: TypeList;
    private named: PairIndex;
    // The solution with what the members say so far.
    slots: Slots;
    found: boolean;

    constructor(equation: InputEquation, slots: owned<Slots>) {
        this.equation = equation;
        this.patterns = new IdList<TypeRow>();
        this.taken = new PairIndex();
        this.names = new IdList<TypeRow>();
        this.named = new PairIndex();
        this.slots = move(slots);
        this.found = false;
    }

    add(this: mut<Built>, types: Types, pattern: TypeId): void {
        if (this.slots.variable(types, pattern) === null) {
            this.patterns.append(pattern);
        } else {
            this.names.append(pattern);
        }
    }

    // A parameter that has its type takes this type and its members, before the others are compared.
    private known(this: mut<Built>, types: Types, rest: mut<Rest>): void {
        for (let i: uint32 = 0; i < this.names.count(); i += 1) {
            const position = this.slots.variable(types, this.names.at(i));
            if (position === null || this.slots.at(position).site === null || this.named.insert(i, 0, 0) !== null) {
                continue;
            }
            const known = members(types, this.slots.at(position).type);
            for (let next: uint32 = 0; next < known.count(); next += 1) {
                rest.takeSame(known.at(next));
            }
        }
    }

    // The solution if this member is the other one, or null if it cannot be.
    private fit(context: Context, position: uint32, actual: TypeId, reports: mut<Reports>): Slots | null {
        let slots = this.slots.copy();
        let work = new Equations(this.equation.site);
        work.add(this.patterns.at(position), actual);
        return work.solve(context, slots, reports) && !work.misfit ? move(slots) : null;
    }

    // Whether another member could take it too.
    private shared(context: Context, position: uint32, actual: TypeId, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.patterns.count(); i += 1) {
            if (i !== position && this.taken.lookup(i, 0) === null && this.fit(context, i, actual, reports) !== null) {
                return true;
            }
        }
        return false;
    }

    // Gives one member its only counterpart, and then the result is null. If there is none, whether a member has several.
    private step(this: mut<Built>, context: Context, rest: mut<Rest>, reports: mut<Reports>): boolean | null {
        const types = context.headers.types();
        const site = context.bindings.syntax().span(this.equation.site);
        let unsure = false;
        for (let i: uint32 = 0; i < this.patterns.count(); i += 1) {
            if (this.taken.lookup(i, 0) !== null) {
                continue;
            }
            if (!reports.admitWork(chargeCandidate, rest.types.count(), site)) {
                return true;
            }
            const known = !this.slots.waits(types, this.patterns.at(i), site, reports);
            let count: uint32 = 0;
            let at: uint32 = 0;
            let slots: Slots | null = null;
            for (let next: uint32 = 0; next < rest.types.count(); next += 1) {
                let fit = this.fit(context, i, rest.types.at(next), reports);
                if (fit === null) {
                    continue;
                }
                count += 1;
                at = next;
                slots = move(fit);
            }
            if (count === 0 || slots === null) {
                continue;
            }
            if (count > 1 || (!known && this.shared(context, i, rest.types.at(at), reports))) {
                unsure = true;
                continue;
            }
            this.taken.insert(i, 0, 0);
            this.slots = move(slots);
            this.found = true;
            rest.take(at);
            return null;
        }
        return unsure;
    }

    // Whether a member stays undecided.
    solve(this: mut<Built>, context: Context, rest: mut<Rest>, reports: mut<Reports>): boolean {
        while (true) {
            this.known(context.headers.types(), rest);
            const unsure = this.step(context, rest, reports);
            if (unsure !== null || reports.stopped()) {
                return unsure ?? true;
            }
        }
    }
}

// What the members of the parameter say about those of the argument.
export function remainder(context: Context, slots: Slots, equation: InputEquation, reports: mut<Reports>): Remainder {
    const types = context.headers.types();
    const patterns = members(types, equation.pattern);
    let rest = new Rest(members(types, equation.actual));
    let built = new Built(equation, slots.copy());
    for (let i: uint32 = 0; i < patterns.count(); i += 1) {
        const pattern = patterns.at(i);
        if (!types.open(pattern)) {
            rest.takeSame(pattern);
        } else {
            built.add(types, pattern);
        }
    }
    const unsure = built.solve(context, rest, reports);
    let open: uint32 | null = null;
    let bare: uint32 = 0;
    for (let i: uint32 = 0; i < patterns.count(); i += 1) {
        const position = slots.variable(types, patterns.at(i));
        if (position === null) {
            continue;
        }
        if (built.slots.at(position).site !== null) {
            continue;
        }
        open = position;
        bare += 1;
    }
    const only = bare === 1 && !unsure ? open : null;
    let solution: Slots | null = null;
    if (built.found) {
        solution = built.slots.copy();
    }
    return new Remainder(equation.site, move(rest).left(), move(solution), only, bare === 0 && !unsure);
}

// The parameter that a written number or array goes to in this union. Null if another member takes it.
export function free(
    context: Context,
    slots: Slots,
    pattern: TypeId,
    literal: NodeId,
    reports: mut<Reports>,
): uint32 | null {
    const types = context.headers.types();
    if (!types.kind(pattern).same(kindUnion)) {
        return null;
    }
    let open: uint32 | null = null;
    for (let i: uint32 = 0; i < types.alternativeCount(pattern); i += 1) {
        const member = types.alternative(pattern, i);
        const position = slots.variable(types, member);
        if (position !== null && slots.at(position).site === null) {
            if (open !== null) {
                return null;
            }
            open = position;
            continue;
        }
        const known = members(types, position === null ? member : slots.at(position).type);
        for (let next: uint32 = 0; next < known.count(); next += 1) {
            if (takes(context, known.at(next), literal, reports)) {
                return null;
            }
        }
    }
    return open;
}

// Whether the type has this number, with its sign.
function takes(context: Context, type: TypeId, literal: NodeId, reports: mut<Reports>): boolean {
    const types = context.headers.types();
    if (numericChoices(types, context.declared(type), false) === null) {
        return false;
    }
    const value = fitNumber(context, literal, type, reports, false);
    return value !== null && !is<Unfit>(value);
}
