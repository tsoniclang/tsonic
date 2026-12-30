import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueKIND01 } from "../../diagnostics/codes.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { Types } from "../formation/formation.js";
import {
    children,
    Application,
    ConstructorType,
    SelfType,
    Signature,
    StaticCalculation,
    UnionType,
    Variable,
    Wildcard,
    noArguments,
    type TypeId,
    type TypeRange,
    type TypeRow,
} from "../rows/type-rows.js";
import { sameHead } from "./substitution.js";

export class Pattern implements ImplicitlyCopyable {
    readonly subject: TypeId;
    readonly expected: TypeId;
    readonly captures: TypeRange;

    constructor(subject: TypeId, expected: TypeId, captures: TypeRange) {
        this.subject = subject;
        this.expected = expected;
        this.captures = captures;
    }
}

export class Apart implements ImplicitlyCopyable {}

export class Blocked implements ImplicitlyCopyable {
    readonly term: TypeId;

    constructor(term: TypeId) {
        this.term = term;
    }
}

class Pair implements ImplicitlyCopyable {
    readonly actual: TypeId;
    readonly expected: TypeId;

    constructor(actual: TypeId, expected: TypeId) {
        this.actual = actual;
        this.expected = expected;
    }
}

const apart = new Apart();

// A constructor application may erase all its inputs. Even an occurs
// check must see the application as one unknown, not look through it.
function opaque(types: Types, term: TypeId): boolean {
    const shape = types.at(term).shape;
    if (is<Variable | SelfType | Application | StaticCalculation>(shape)) {
        return true;
    }
    return is<UnionType | ConstructorType>(shape) && types.open(term);
}

function lookup(table: PairIndex, term: TypeId): TypeId | null {
    const position = table.lookup(term.position, 0);
    return position === null ? null : new Id<TypeRow>(position);
}

// This table is private to apartness. A substitution that could make the
// types equal must never become a capture or a solution of a call.
class Trial {
    private links: PairIndex;
    blocked: TypeId | null;

    constructor() {
        this.links = new PairIndex();
        this.blocked = null;
    }

    resolve(term: TypeId): TypeId {
        let result = term;
        let next = lookup(this.links, result);
        while (next !== null) {
            result = next;
            next = lookup(this.links, result);
        }
        return result;
    }

    bind(this: mut<Trial>, types: Types, pair: Pair, site: Span, reports: mut<Reports>): boolean | null {
        const variable = pair.actual;
        const target = pair.expected;
        if (this.blocked === null) {
            this.blocked = variable;
        }
        if (types.open(target) && !opaque(types, target)) {
            let pending = new IdList<TypeRow>();
            let seen = new PairIndex();
            pending.append(target);
            while (pending.count() !== 0) {
                const item = this.resolve(pending.pop());
                if (variable.same(item)) {
                    return false;
                }
                if (opaque(types, item) || seen.insert(item.position, 0, 0) !== null) {
                    continue;
                }
                const shape = types.at(item).shape;
                const parts = children(shape);
                if (parts === null) {
                    continue;
                }
                if (!reports.admitWork(chargeRelation, parts.count + 1, site)) {
                    return null;
                }
                if (is<Signature>(shape)) {
                    pending.append(shape.result);
                }
                for (let i: uint32 = 0; i < parts.count; i += 1) {
                    pending.append(types.argument(parts, i));
                }
            }
        }
        this.links.insert(variable.position, 0, target.position);
        return true;
    }
}

class Match {
    private pending: List<Pair>;
    private compared: PairIndex;
    private inputs: PairIndex;
    private captured: PairIndex;
    private trial: Trial;
    private rigid: boolean;

    constructor(types: Types, captures: TypeRange) {
        this.pending = createList<Pair>();
        this.compared = new PairIndex();
        this.inputs = new PairIndex();
        this.captured = new PairIndex();
        this.trial = new Trial();
        this.rigid = false;
        for (let i: uint32 = 0; i < captures.count; i += 1) {
            this.inputs.insert(types.argument(captures, i).position, 0, i);
        }
    }

    private capture(this: mut<Match>, variable: TypeId, value: TypeId): void {
        const prior = this.captured.insert(variable.position, 0, value.position);
        if (prior !== null && prior !== value.position) {
            appendRow(this.pending, new Pair(value, new Id<TypeRow>(prior)));
        }
    }

    // The declaration has checked that the capture excludes every fixed arm.
    // On a closed subject the complement is unique, including the empty one.
    private residual(
        this: mut<Match>,
        types: mut<Types>,
        pair: Pair,
        site: Span,
        reports: mut<Reports>,
    ): boolean | null {
        const actual = pair.actual;
        const expected = pair.expected;
        const count = types.memberCount(expected);
        const width = types.memberCount(actual);
        if (!reports.admitWork(chargeRelation, count + width, site)) {
            return null;
        }
        let fixed = new PairIndex();
        let hole: TypeId | null = null;
        for (let i: uint32 = 0; i < count; i += 1) {
            const arm = types.member(expected, i);
            if (this.inputs.lookup(arm.position, 0) !== null) {
                if (hole !== null) {
                    reports.report(Finding.plain(issueKIND01, site, null));
                    return null;
                }
                hole = arm;
            } else if (types.open(arm)) {
                return this.trial.bind(types, new Pair(expected, actual), site, reports);
            } else {
                fixed.insert(arm.position, 0, 0);
            }
        }
        if (hole === null) {
            return false;
        }
        let rest = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < width; i += 1) {
            const arm = types.member(actual, i);
            if (fixed.lookup(arm.position, 0) === null) {
                rest.append(arm);
            }
        }
        if (width !== fixed.count() + rest.count()) {
            return false;
        }
        const result = types.sortedUnion(rest);
        this.capture(hole, result);
        rest.clear();
        for (let i: uint32 = 0; i < count; i += 1) {
            const arm = types.member(expected, i);
            rest.append(arm.same(hole) ? result : arm);
        }
        const rebuilt = types.union(rest, reports, site);
        return rebuilt === null ? null : actual.same(rebuilt);
    }

    private project(this: mut<Match>, types: Types, pair: Pair, site: Span, reports: mut<Reports>): boolean | null {
        const a = pair.actual;
        const b = pair.expected;
        const left = types.at(a);
        const right = types.at(b);
        const x = left.contract;
        const y = right.contract;
        if (x === null ? y !== null : y === null || x.key() !== y.key()) {
            return false;
        }
        const fn = left.shape;
        const other = right.shape;
        if (is<Signature>(fn) && is<Signature>(other)) {
            if (!fn.binding.same(other.binding) || fn.inputs.count !== other.inputs.count) {
                return false;
            }
            if (!reports.admitWork(chargeRelation, fn.inputs.count + 1, site)) {
                return null;
            }
            appendRow(this.pending, new Pair(fn.result, other.result));
            for (let end = fn.inputs.count; end > 0; end -= 1) {
                const actual = types.input(a, end - 1);
                const expected = types.input(b, end - 1);
                if (!actual.access.same(expected.access)) {
                    return false;
                }
                appendRow(this.pending, new Pair(actual.type, expected.type));
            }
            return true;
        }
        if (!sameHead(types, b, a) || types.argumentCount(a) !== types.argumentCount(b)) {
            return false;
        }
        const width = types.argumentCount(a);
        if (!reports.admitWork(chargeRelation, width, site)) {
            return null;
        }
        for (let end = width; end > 0; end -= 1) {
            const actual = types.argument(a, end - 1);
            const expected = types.argument(b, end - 1);
            appendRow(this.pending, new Pair(actual, expected));
        }
        return true;
    }

    private compare(
        this: mut<Match>,
        types: mut<Types>,
        pair: Pair,
        site: Span,
        reports: mut<Reports>,
    ): boolean | null {
        if (this.inputs.lookup(pair.expected.position, 0) !== null) {
            this.capture(pair.expected, pair.actual);
            return true;
        }
        const a = this.trial.resolve(pair.actual);
        const b = this.trial.resolve(pair.expected);
        if (a.same(b) || (!this.rigid && (is<Wildcard>(types.at(b).shape) || is<Wildcard>(types.at(a).shape)))) {
            return true;
        }
        if (this.compared.insert(a.position, b.position, 0) !== null) {
            return true;
        }
        if (this.rigid) {
            return this.project(types, new Pair(a, b), site, reports);
        }
        if (opaque(types, a)) {
            return this.trial.bind(types, new Pair(a, b), site, reports);
        }
        if (is<UnionType>(types.at(b).shape) && types.open(b) && !types.open(a)) {
            return this.residual(types, new Pair(a, b), site, reports);
        }
        if (opaque(types, b)) {
            return this.trial.bind(types, new Pair(b, a), site, reports);
        }
        return this.project(types, new Pair(a, b), site, reports);
    }

    private drain(this: mut<Match>, types: mut<Types>, site: Span, reports: mut<Reports>): boolean | null {
        while (rowCount(this.pending) !== 0) {
            const pair = popRow(this.pending);
            const answer = this.compare(types, pair, site, reports);
            if (answer === null || !answer) {
                return answer;
            }
        }
        return true;
    }

    private rows(this: mut<Match>, types: Types, left: TypeRange, right: TypeRange): void {
        for (let n = left.count; n > 0; n -= 1) {
            appendRow(this.pending, new Pair(types.argument(left, n - 1), types.argument(right, n - 1)));
        }
    }

    agrees(
        this: mut<Match>,
        types: mut<Types>,
        left: Mapping,
        right: Mapping,
        site: Span,
        reports: mut<Reports>,
    ): boolean | null {
        this.rows(types, left.inputs, right.inputs);
        const overlap = this.drain(types, site, reports);
        if (overlap === null || !overlap) {
            return overlap === null ? null : true;
        }
        this.rigid = true;
        this.rows(types, left.outputs, right.outputs);
        return this.drain(types, site, reports);
    }

    run(
        this: mut<Match>,
        types: mut<Types>,
        pattern: Pattern,
        site: Span,
        reports: mut<Reports>,
    ): TypeRange | Apart | Blocked | null {
        appendRow(this.pending, new Pair(pattern.subject, pattern.expected));
        const possible = this.drain(types, site, reports);
        if (possible === null || !possible) {
            return possible === null ? null : apart;
        }
        const blocked = this.trial.blocked;
        if (blocked !== null) {
            return new Blocked(blocked);
        }
        if (pattern.captures.count === 0) {
            return noArguments;
        }
        let result = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < pattern.captures.count; i += 1) {
            const capture = types.argument(pattern.captures, i);
            const value = lookup(this.captured, capture);
            if (value === null) {
                reports.report(Finding.plain(issueKIND01, site, null));
                return null;
            }
            result.append(value);
        }
        return types.list(result);
    }
}

export function match(
    types: mut<Types>,
    pattern: Pattern,
    site: Span,
    reports: mut<Reports>,
): TypeRange | Apart | Blocked | null {
    if (!reports.admitWork(chargeRelation, pattern.captures.count + 1, site)) {
        return null;
    }
    if (pattern.captures.count === 0 && pattern.subject.same(pattern.expected)) {
        return noArguments;
    }
    let work = new Match(types, pattern.captures);
    return work.run(types, pattern, site, reports);
}

// An ordered key and its associated answers from one claim. The
// signature layer alone selects key and output positions.
export class Mapping implements ImplicitlyCopyable {
    readonly inputs: TypeRange;
    readonly outputs: TypeRange;

    constructor(inputs: TypeRange, outputs: TypeRange) {
        this.inputs = inputs;
        this.outputs = outputs;
    }
}

// Unify corresponding keys in one private trial. Disjoint keys agree
// vacuously. Otherwise their answers must already be equal under exactly
// those equations. Never bind an additional variable for an answer.
export function consistent(
    types: mut<Types>,
    left: Mapping,
    right: Mapping,
    site: Span,
    reports: mut<Reports>,
): boolean | null {
    if (left.inputs.count !== right.inputs.count || left.outputs.count !== right.outputs.count) {
        return false;
    }
    if (!reports.admitWork(chargeRelation, left.inputs.count + left.outputs.count + 1, site)) {
        return null;
    }
    let work = new Match(types, noArguments);
    return work.agrees(types, left, right, site, reports);
}
