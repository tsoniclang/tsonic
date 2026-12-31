import { numericChoices } from "../../types/formation/scalar-choices.js";
import { IdList } from "../../base/identity/list.js";
import { ungroup } from "../../names/modules/resolution.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { domainFloat64, type NumericDomain } from "../../names/declarations/standard.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { ArrayLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { hasElements, Kind, kindArray, kindList, kindNever, kindUnion } from "../../types/domains/domains.js";
import { accepts } from "../../types/relations/relations.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import { misfit } from "../inference/alternatives.js";
import { arrayOf, asked, countOf } from "./arrays.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import { type ExpressionId, Faulty, type TypedExpression } from "../rows/expressions.js";
import type { Inference } from "../inference/inference.js";
import { silent } from "../inference/interfaces.js";
import { fitNumber, writtenNumber } from "../values/literals.js";
import { Peers } from "../values/peers.js";
import { elementNode, listOf, spreadAt, spreads } from "./spread.js";

// The literal itself or something in it. It is a literal with `count` elements, a number with a domain, or a value.
class Part implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly depth: uint32;
    readonly count: uint32 | null;
    readonly domain: NumericDomain | null;
    // The list in `...list`, or a literal with such a part.
    readonly several: boolean;

    constructor(node: NodeId, depth: uint32, count: uint32 | null, domain: NumericDomain | null, several: boolean) {
        this.several = several;
        this.node = node;
        this.depth = depth;
        this.count = count;
        this.domain = domain;
    }

    waits(): boolean {
        return this.count !== null || this.domain !== null;
    }
}

// What stands at one depth: the type of the first value, the first literal and the default of the numbers.
class Level implements ImplicitlyCopyable {
    readonly type: TypeId | null;
    readonly literal: uint32 | null;
    readonly domain: NumericDomain | null;

    constructor(type: TypeId | null, literal: uint32 | null, domain: NumericDomain | null) {
        this.type = type;
        this.literal = literal;
        this.domain = domain;
    }
}

// A value with its type, or with that of its elements if they stand here.
class Given implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly type: TypeId;

    constructor(id: ExpressionId, type: TypeId) {
        this.id = id;
        this.type = type;
    }
}

// The type of a literal or a number without a place. It is only a default if no value says it.
class Alone implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly said: boolean;

    constructor(type: TypeId, said: boolean) {
        this.type = type;
        this.said = said;
    }
}

function wider(first: NumericDomain | null, second: NumericDomain): NumericDomain {
    return first === null || second.same(domainFloat64) ? second : first;
}

// An array literal whose place is not known yet. The parts are in the order of the source, a literal before its elements.
export class Brackets {
    private parts: List<Part>;
    private values: List<Given | null>;
    private levels: List<Level>;
    // False after a finding in an element.
    sound: boolean;

    constructor() {
        this.parts = createList<Part>();
        this.values = createList<Given | null>();
        this.levels = createList<Level>();
        this.sound = true;
    }

    add(this: mut<Brackets>, part: Part): void {
        const position = rowCount(this.parts);
        appendRow(this.parts, part);
        appendRow<Given | null>(this.values, null);
        if (part.depth === rowCount(this.levels)) {
            appendRow(this.levels, new Level(null, null, null));
        }
        const level: Level = rowAt(this.levels, part.depth);
        const literal = part.count === null ? level.literal : (level.literal ?? position);
        const own = part.domain;
        const domain = own === null ? level.domain : wider(level.domain, own);
        exchangeRow(this.levels, part.depth, new Level(level.type, literal, domain));
    }

    node(position: uint32): NodeId {
        return rowAt(this.parts, position).node;
    }

    // The next element that has to be typed before the place is known.
    next(from: uint32): uint32 | null {
        for (let i = from; i < rowCount(this.parts); i += 1) {
            if (!rowAt(this.parts, i).waits()) {
                return i;
            }
        }
        return null;
    }

    // What the values beside this one are.
    expected(position: uint32): TypeId | null {
        const part = rowAt(this.parts, position);
        return part.several ? null : rowAt(this.levels, part.depth).type;
    }

    source(position: uint32): boolean {
        return rowAt(this.parts, position).several;
    }

    // A value that never arrives says nothing about its type.
    give(this: mut<Brackets>, context: Context, rows: TypedRows, position: uint32, id: ExpressionId): void {
        const value: TypedExpression = rows.expressions.at(id);
        const part = rowAt(this.parts, position);
        const types = context.headers.types();
        const type = part.several && hasElements(types.kind(value.type)) ? types.argument(value.type, 0) : value.type;
        exchangeRow<Given | null>(this.values, position, new Given(id, type));
        if (is<Faulty>(value.meaning)) {
            this.sound = false;
        }
        const depth = part.depth;
        const level: Level = rowAt(this.levels, depth);
        if (level.type !== null || is<Faulty>(value.meaning) || types.kind(type).same(kindNever)) {
            return;
        }
        exchangeRow(this.levels, depth, new Level(type, level.literal, level.domain));
    }

    // Takes the values from the end of the list.
    take(this: mut<Brackets>, context: Context, rows: TypedRows, results: mut<IdList<TypedExpression>>): void {
        let given = new IdList<TypedExpression>();
        for (let i = this.next(0); i !== null; i = this.next(i + 1)) {
            given.append(results.pop());
        }
        for (let i = this.next(0); i !== null; i = this.next(i + 1)) {
            this.give(context, rows, i, given.pop());
        }
    }

    // The type of the literal at this position without a place. Null if it has no elements.
    private alone(context: mut<Context>, position: uint32): Alone | null {
        // Null for a list.
        let counts = createList<uint32 | null>();
        let found: Alone | null = null;
        let literal: uint32 | null = position;
        while (literal !== null) {
            const part: Part = rowAt(this.parts, literal);
            appendRow<uint32 | null>(counts, part.several ? null : (part.count ?? 0));
            let domain: NumericDomain | null = null;
            let at: uint32 = literal + 1;
            literal = null;
            while (at < rowCount(this.parts)) {
                const element: Part = rowAt(this.parts, at);
                if (element.depth !== part.depth + 1) {
                    break;
                }
                const own = element.domain;
                if (own !== null) {
                    domain = wider(domain, own);
                    at += 1;
                    continue;
                }
                const value = rowAt(this.values, at);
                if (value === null) {
                    literal = at;
                } else {
                    found = new Alone(value.type, true);
                }
                break;
            }
            if (literal === null && found === null && domain !== null) {
                found = new Alone(context.headers.types().existingPrimitive(new Kind(domain)), false);
            }
        }
        if (found === null) {
            return null;
        }
        let type = found.type;
        while (rowCount(counts) !== 0) {
            const count = popRow(counts);
            type = count === null ? listOf(context, type) : arrayOf(context, type, count);
        }
        return new Alone(type, found.said);
    }

    // What stands at this depth, if the parameter is a type parameter there.
    private whole(context: mut<Context>, level: Level): Alone | null {
        const literal = level.literal;
        if (literal !== null) {
            return this.alone(context, literal);
        }
        const domain = level.domain;
        return domain === null ? null : new Alone(context.headers.types().existingPrimitive(new Kind(domain)), false);
    }

    // Each number goes to a member of a union that has it, and only the others say something about the parameter.
    private taker(
        context: Context,
        solution: Inference,
        pattern: TypeId,
        depth: uint32,
        reports: mut<Reports>,
    ): uint32 | null {
        for (let i: uint32 = 0; i < rowCount(this.parts); i += 1) {
            const part: Part = rowAt(this.parts, i);
            if (part.depth !== depth || part.domain === null) {
                continue;
            }
            const slot = solution.taker(context, pattern, part.node, reports);
            if (slot !== null) {
                return slot;
            }
        }
        return null;
    }

    // What the elements say about the parameter, or only the defaults of the numbers. False if it contradicts an earlier argument.
    tell(
        context: mut<Context>,
        solution: mut<Inference>,
        input: TypeId,
        defaults: boolean,
        reports: mut<Reports>,
    ): boolean {
        const node = this.node(0);
        let pattern = input;
        for (let depth: uint32 = 0; depth < rowCount(this.levels); depth += 1) {
            if (!context.headers.types().open(pattern)) {
                return true;
            }
            const level: Level = rowAt(this.levels, depth);
            const type = level.type;
            if (!defaults && type !== null) {
                const subject = context.declared(type);
                if (
                    !silent(context, pattern, subject, node, reports) &&
                    !solution.match(context, pattern, type, node, reports)
                ) {
                    return false;
                }
            }
            const array = asked(context.headers.types(), pattern);
            const literal = level.literal;
            if (array === null) {
                const own = type === null ? this.whole(context, level) : null;
                if (own === null || own.said === defaults) {
                    return true;
                }
                if (defaults) {
                    const slot =
                        literal !== null
                            ? solution.taker(context, pattern, node, reports)
                            : this.taker(context, solution, pattern, depth, reports);
                    return solution.literal(slot, own.type, node);
                }
                return solution.match(context, pattern, own.type, node, reports);
            }
            if (literal === null) {
                return true;
            }
            if (!defaults && context.headers.types().kind(array).same(kindArray)) {
                const part: Part = rowAt(this.parts, literal);
                // Nobody can say here how many elements it has.
                if (part.several) {
                    return false;
                }
                const count = countOf(context, part.count ?? 0);
                if (!solution.match(context, context.headers.types().extent(array), count, node, reports)) {
                    return false;
                }
            }
            pattern = context.headers.types().argument(array, 0);
        }
        return true;
    }

    // The array that the literal at this position is in this place. Null if the place takes no such array.
    private placed(context: mut<Context>, position: uint32, place: TypeId, reports: mut<Reports>): TypeId | null {
        const part: Part = rowAt(this.parts, position);
        const types = context.headers.types();
        const array = asked(types, place);
        if (array === null) {
            const own = this.alone(context, position);
            const site = context.bindings.syntax().span(this.node(position));
            return own !== null && accepts(context.headers.types(), place, own.type, reports, site) ? own.type : null;
        }
        if (!types.kind(array).same(kindArray)) {
            return array;
        }
        const size = types.size(types.extent(array));
        const count = part.count;
        return !part.several && (size === null || (count !== null && size === count)) ? array : null;
    }

    // Whether the elements fit a parameter by their types. Each literal and each element has a grade, and lower is better.
    fits(
        context: mut<Context>,
        rows: TypedRows,
        input: TypeId,
        grades: mut<Uint32Vector>,
        reports: mut<Reports>,
    ): boolean {
        if (!this.sound) {
            return false;
        }
        // By depth.
        let places = new IdList<TypeRow>();
        places.append(input);
        for (let i: uint32 = 0; i < rowCount(this.parts); i += 1) {
            const part: Part = rowAt(this.parts, i);
            const place = places.at(part.depth);
            const value: Given | null = rowAt(this.values, i);
            const count = part.count;
            const domain = part.domain;
            if (value !== null) {
                const apart = part.several
                    ? !value.type.same(place)
                    : misfit(context, rows, place, value.id, reports) !== null;
                if (apart) {
                    return false;
                }
                grades.append(value.type.same(place) ? 0 : 1);
            } else if (domain !== null) {
                const grade = numberGrade(context, part.node, domain, place, reports);
                if (grade === null) {
                    return false;
                }
                grades.append(grade);
            } else if (count !== null) {
                const array = this.placed(context, i, place, reports);
                if (array === null) {
                    return false;
                }
                const types = context.headers.types();
                const form: uint32 = types.kind(array).same(part.several ? kindList : kindArray) ? 0 : 2;
                grades.append(array.same(place) ? form : form + 1);
                if (places.count() === part.depth + 1) {
                    places.append(types.argument(array, 0));
                }
            } else {
                throw new Error("An element without a value");
            }
        }
        return !reports.stopped();
    }

    // The values by their nodes, for the time when the array is made.
    list(values: mut<PairIndex>): void {
        for (let i: uint32 = 0; i < rowCount(this.parts); i += 1) {
            const value: Given | null = rowAt(this.values, i);
            if (value !== null) {
                values.insert(this.node(i).position, 0, value.id.position);
            }
        }
    }
}

// How well a number fits its place. Null if it does not.
function numberGrade(
    context: Context,
    node: NodeId,
    domain: NumericDomain,
    place: TypeId,
    reports: mut<Reports>,
): uint32 | null {
    const types = context.headers.types();
    const syntax = context.bindings.syntax();
    const union = types.kind(place).same(kindUnion);
    if (writtenNumber(syntax, node) !== null) {
        const mark = reports.beginTrial();
        const value = fitNumber(context, node, place, reports, false);
        reports.discardTrial(mark);
        const inside: uint32 = union ? 1 : 0;
        if (is<OpenNumber>(value)) {
            return inside + 2;
        }
        if (!is<Scalar>(value)) {
            return null;
        }
        return value.kind.same(new Kind(domain)) ? inside : inside + 2;
    }
    // A calculation has its default type in a union.
    const own = types.existingPrimitive(new Kind(domain));
    if (union) {
        return accepts(types, place, own, reports, syntax.span(node)) ? 1 : null;
    }
    const set = numericChoices(types, context.declared(place), false);
    if (set === null) {
        return null;
    }
    if (place.same(own)) {
        return 0;
    }
    return domain.same(domainFloat64) && set.first(true) !== null ? null : 2;
}

class Step implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly depth: uint32;

    constructor(node: NodeId, depth: uint32) {
        this.node = node;
        this.depth = depth;
    }
}

// The parts of a literal, which can stand in parentheses.
export function brackets(context: Context, root: NodeId, reports: mut<Reports>): Brackets {
    const syntax = context.bindings.syntax();
    let result = new Brackets();
    let peers = new Peers();
    let pending = createList<Step>();
    appendRow(pending, new Step(root, 0));
    while (rowCount(pending) !== 0 && !reports.stopped()) {
        const step = popRow(pending);
        if (spreadAt(syntax, step.node)) {
            result.add(new Part(elementNode(syntax, step.node), step.depth, null, null, true));
            continue;
        }
        const literal = ungroup(syntax, step.node);
        const data = syntax.production(literal);
        if (!is<ArrayLiteral>(data)) {
            result.add(new Part(step.node, step.depth, null, peers.inspect(syntax, step.node, reports), false));
            continue;
        }
        const count = data.elements.count;
        if (!reports.admitWork(chargeCandidate, count, syntax.span(literal))) {
            break;
        }
        result.add(new Part(step.node, step.depth, count, null, spreads(syntax, literal, data)));
        for (let i = count; i > 0; i -= 1) {
            appendRow(pending, new Step(syntax.child(literal, data.elements.first + i - 1), step.depth + 1));
        }
    }
    return move(result);
}
