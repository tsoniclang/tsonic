// The order of the members of a union as an AST shows it. It comes from the types themselves, so that it is the same for every
// target and every order of files.
import { compareScalars } from "../../base/text/text-order.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { zeros } from "../../base/identity/uint32-vector.js";
import { chargeOrdering } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    type int32,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { Calculation } from "../../types/domains/arithmetic.js";
import {
    type Kind,
    kindAbsence,
    kindArray,
    kindBoolean,
    kindChar,
    kindFloat16,
    kindBFloat16,
    kindFloat32,
    kindFloat64,
    kindInt16,
    kindInt32,
    kindInt64,
    kindInt128,
    kindInt8,
    kindList,
    kindNominal,
    kindRecord,
    kindStaticValue,
    kindString,
    kindUInt16,
    kindUInt32,
    kindUInt64,
    kindUInt128,
    kindUInt8,
    kindUnion,
    numeric,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { orderOf, relationLess } from "../../types/domains/operators.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { settledText } from "../relations/declared-text.js";

// Null for another kind of type.
function basicRank(kind: Kind): uint32 | null {
    if (kind.same(kindBoolean)) {
        return 0;
    }
    if (kind.same(kindInt8)) {
        return 1;
    }
    if (kind.same(kindUInt8)) {
        return 2;
    }
    if (kind.same(kindInt16)) {
        return 3;
    }
    if (kind.same(kindUInt16)) {
        return 4;
    }
    if (kind.same(kindInt32)) {
        return 5;
    }
    if (kind.same(kindUInt32)) {
        return 6;
    }
    if (kind.same(kindInt64)) {
        return 7;
    }
    if (kind.same(kindUInt64)) {
        return 8;
    }
    if (kind.same(kindInt128)) {
        return 9;
    }
    if (kind.same(kindUInt128)) {
        return 10;
    }
    if (kind.same(kindFloat16)) {
        return 11;
    }
    if (kind.same(kindBFloat16)) {
        return 12;
    }
    if (kind.same(kindFloat32)) {
        return 13;
    }
    if (kind.same(kindFloat64)) {
        return 14;
    }
    if (kind.same(kindChar)) {
        return 15;
    }
    if (kind.same(kindString)) {
        return 16;
    }
    return kind.same(kindAbsence) ? 17 : null;
}

export function basic(kind: Kind): boolean {
    return basicRank(kind) !== null;
}

// Null for a kind of type that no AST shows.
function rankOf(kind: Kind): uint32 | null {
    if (basic(kind)) {
        return 0;
    }
    if (kind.same(kindArray)) {
        return 1;
    }
    if (kind.same(kindList)) {
        return 2;
    }
    if (kind.same(kindRecord)) {
        return 3;
    }
    if (kind.same(kindNominal)) {
        return 4;
    }
    return kind.same(kindUnion) ? 5 : null;
}

// Whether the kind has a place in the order.
export function ranked(kind: Kind): boolean {
    return rankOf(kind) !== null;
}

function direction(left: uint32, right: uint32): int32 {
    return left === right ? 0 : left < right ? -1 : 1;
}

class Pairing implements ImplicitlyCopyable {
    readonly left: TypeId;
    readonly right: TypeId;
    // The argument of the two members that it belongs to.
    readonly argument: uint32 | null;

    constructor(left: TypeId, right: TypeId, argument: uint32 | null) {
        this.left = left;
        this.right = right;
        this.argument = argument;
    }
}

// What decides if everything before it is equal.
class Verdict implements ImplicitlyCopyable {
    readonly order: int32;

    constructor(order: int32) {
        this.order = order;
    }
}

// Two types that have no order, and the argument in which they differ.
export class Unordered implements ImplicitlyCopyable {
    readonly left: TypeId;
    readonly right: TypeId;
    readonly argument: uint32 | null;

    constructor(left: TypeId, right: TypeId, argument: uint32 | null) {
        this.left = left;
        this.right = right;
        this.argument = argument;
    }
}

class Members {
    readonly types: IdList<TypeRow>;
    readonly absent: boolean;

    constructor(types: owned<IdList<TypeRow>>, absent: boolean) {
        this.types = move(types);
        this.absent = absent;
    }
}

class Turn implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly leaving: boolean;

    constructor(type: TypeId, leaving: boolean) {
        this.type = type;
        this.leaving = leaving;
    }
}

export class DescribedOrder {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly site: Span;
    private calculation: Calculation;
    private positions: PairIndex;
    // The ordered members of each union, or a pair without an order.
    private rows: List<Members | Unordered>;

    constructor(bindings: Bindings, site: Span) {
        this.bindings = bindings;
        this.site = site;
        this.calculation = new Calculation();
        this.positions = new PairIndex();
        this.rows = createList<Members | Unordered>();
    }

    private row(union: TypeId): borrow<Members | Unordered, this> {
        const position = this.positions.lookup(union.position, 0);
        if (position === null) {
            throw new Error("The members were not ordered");
        }
        return rowAt(this.rows, position);
    }

    member(union: TypeId, position: uint32): TypeId {
        const row: borrow<Members | Unordered> = this.row(union);
        if (!is<Members>(row)) {
            throw new Error("The members have no order");
        }
        return row.types.at(position);
    }

    count(union: TypeId): uint32 {
        const row: borrow<Members | Unordered> = this.row(union);
        if (!is<Members>(row)) {
            throw new Error("The members have no order");
        }
        return row.types.count();
    }

    absent(union: TypeId): boolean {
        const row: borrow<Members | Unordered> = this.row(union);
        return is<Members>(row) && row.absent;
    }

    // Null if the members have an order.
    refused(union: TypeId): Unordered | null {
        const row: borrow<Members | Unordered> = this.row(union);
        return is<Unordered>(row) ? row : null;
    }

    // Orders the members of the union, after those of every union inside of it. False if the work is refused.
    prepare(this: mut<DescribedOrder>, headers: Headers, union: TypeId, reports: mut<Reports>): boolean {
        const types: borrow<Types> = headers.types();
        let seen = new PairIndex();
        let pending = createList<Turn>();
        appendRow(pending, new Turn(union, false));
        while (rowCount(pending) !== 0) {
            const turn = popRow(pending);
            const type = turn.type;
            if (turn.leaving) {
                if (!this.sort(headers, type, reports)) {
                    return false;
                }
                continue;
            }
            if (this.positions.lookup(type.position, 0) !== null || seen.insert(type.position, 0, 0) !== null) {
                continue;
            }
            const kind = types.kind(type);
            if (basic(kind) || !ranked(kind)) {
                continue;
            }
            const whole = kind.same(kindUnion);
            if (whole) {
                appendRow(pending, new Turn(type, true));
            }
            const count = whole ? types.alternativeCount(type) : types.argumentCount(type);
            if (!reports.admitWork(chargeOrdering, count + 1, this.site)) {
                return false;
            }
            for (let position: uint32 = 0; position < count; position += 1) {
                appendRow(
                    pending,
                    new Turn(whole ? types.alternative(type, position) : types.argument(type, position), false),
                );
            }
        }
        return true;
    }

    // Every pair is compared once. The place of a member is the number of members before it. So neither the answer nor the pair
    // that is named depends on the order in which the compiler has met the types.
    private sort(this: mut<DescribedOrder>, headers: Headers, union: TypeId, reports: mut<Reports>): boolean {
        const types: borrow<Types> = headers.types();
        let members = new IdList<TypeRow>();
        let absent = false;
        for (let position: uint32 = 0; position < types.alternativeCount(union); position += 1) {
            const member = types.alternative(union, position);
            if (types.kind(member).same(kindAbsence)) {
                absent = true;
            } else {
                members.append(member);
            }
        }
        const count = members.count();
        let before = zeros(count);
        let failed = createList<Unordered>();
        for (let left: uint32 = 0; left < count; left += 1) {
            for (let right = left + 1; right < count; right += 1) {
                const answer = this.compare(headers, members.at(left), members.at(right), reports);
                if (answer === null) {
                    return false;
                }
                if (is<Unordered>(answer)) {
                    appendRow(failed, answer);
                } else {
                    const later = answer.order < 0 ? right : left;
                    const known = before.at(later);
                    before.replace(later, known + 1);
                }
            }
        }
        this.positions.insert(union.position, 0, rowCount(this.rows));
        if (rowCount(failed) !== 0) {
            const pair = this.first(headers, failed);
            appendRow<Members | Unordered>(this.rows, pair);
            return true;
        }
        let ordered = new IdList<TypeRow>();
        for (let place: uint32 = 0; place < count; place += 1) {
            for (let position: uint32 = 0; position < count; position += 1) {
                if (before.at(position) === place) {
                    ordered.append(members.at(position));
                }
            }
            if (ordered.count() !== place + 1) {
                throw new Error("Each position in a union must have exactly one member");
            }
        }
        appendRow<Members | Unordered>(this.rows, new Members(move(ordered), absent));
        return true;
    }

    // By the texts of the types, with the smaller one on the left.
    private first(headers: Headers, failed: List<Unordered>): Unordered {
        let least: Unordered = rowAt(failed, 0);
        let left = "";
        let right = "";
        for (let position: uint32 = 0; position < rowCount(failed); position += 1) {
            const row: Unordered = rowAt(failed, position);
            const one = settledText(this.bindings, headers, row.left);
            const other = settledText(this.bindings, headers, row.right);
            const turned = compareScalars(one, other) > 0;
            const small: borrow<string> = turned ? other : one;
            const large = turned ? one : other;
            const order = position === 0 ? -1 : compareScalars(small, left);
            if (order > 0 || (order === 0 && compareScalars(large, right) >= 0)) {
                continue;
            }
            least = turned ? new Unordered(row.right, row.left, row.argument) : row;
            left = small;
            right = large;
        }
        return least;
    }

    // The first part in which the two types differ decides. Null if the work is refused.
    private compare(
        this: mut<DescribedOrder>,
        headers: Headers,
        left: TypeId,
        right: TypeId,
        reports: mut<Reports>,
    ): Verdict | Unordered | null {
        const types: borrow<Types> = headers.types();
        let steps = createList<Pairing | Verdict>();
        appendRow<Pairing | Verdict>(steps, new Pairing(left, right, null));
        while (rowCount(steps) !== 0) {
            if (!reports.admitWork(chargeOrdering, 1, this.site)) {
                return null;
            }
            const step = popRow(steps);
            if (is<Verdict>(step)) {
                return step;
            }
            if (step.left.same(step.right)) {
                continue;
            }
            const one = types.kind(step.left);
            const other = types.kind(step.right);
            if (one.same(kindStaticValue) && other.same(kindStaticValue)) {
                return this.values(types, step);
            }
            const first = rankOf(one);
            const second = rankOf(other);
            if (first === null || second === null) {
                return new Unordered(left, right, step.argument);
            }
            if (first !== second) {
                return new Verdict(direction(first, second));
            }
            if (first === 0) {
                return new Verdict(direction(basicRank(one) ?? 0, basicRank(other) ?? 0));
            }
            if (one.same(kindUnion)) {
                if (!is<Members>(this.row(step.left)) || !is<Members>(this.row(step.right))) {
                    return new Unordered(left, right, step.argument);
                }
                this.unions(step, steps);
                continue;
            }
            const known = one.same(kindRecord)
                ? names(types, step)
                : one.same(kindNominal)
                  ? this.classes(types, step)
                  : 0;
            if (known !== 0) {
                return new Verdict(known);
            }
            for (let position = types.argumentCount(step.left); position > 0; position -= 1) {
                appendRow<Pairing | Verdict>(
                    steps,
                    new Pairing(
                        types.argument(step.left, position - 1),
                        types.argument(step.right, position - 1),
                        step.argument ?? position - 1,
                    ),
                );
            }
        }
        throw new Error("Two types without a difference");
    }

    private values(this: mut<DescribedOrder>, types: Types, step: Pairing): Verdict {
        const left = types.staticValue(step.left);
        const right = types.staticValue(step.right);
        if (is<string>(left)) {
            return new Verdict(is<string>(right) ? compareScalars(left, right) : 1);
        }
        if (is<string>(right)) {
            return new Verdict(-1);
        }
        if (!left.kind.same(right.kind)) {
            const a = basicRank(left.kind);
            const b = basicRank(right.kind);
            if (a === null || b === null) {
                throw new Error("Invalid static domain");
            }
            return new Verdict(direction(a, b));
        }
        const domain = numeric(left.kind);
        if (domain === null) {
            return new Verdict(direction(left.bits.word3, right.bits.word3));
        }
        return new Verdict(this.calculation.compare(orderOf(relationLess), domain, left.bits, right.bits) ? -1 : 1);
    }

    private classes(types: Types, step: Pairing): int32 {
        const left = types.nominalOwner(step.left);
        const right = types.nominalOwner(step.right);
        if (left.same(right)) {
            return 0;
        }
        const syntax = this.bindings.syntax();
        const one = this.bindings.orderingName(left);
        const other = this.bindings.orderingName(right);
        const instance = compareScalars(syntax.span(one).key().instance, syntax.span(other).key().instance);
        if (instance !== 0) {
            return instance;
        }
        // Order by the common logical path, even when the selected file re-exports the class.
        const module = compareScalars(
            syntax.fileOf(one).parsed.unit().logicalPath(),
            syntax.fileOf(other).parsed.unit().logicalPath(),
        );
        return module !== 0 ? module : compareScalars(spelling(syntax, one), spelling(syntax, other));
    }

    // The members one after the other. A list that ends comes first, and `null` decides only between equal lists.
    private unions(step: Pairing, steps: mut<List<Pairing | Verdict>>): void {
        const left = this.count(step.left);
        const right = this.count(step.right);
        const absent = this.absent(step.left);
        appendRow<Pairing | Verdict>(steps, new Verdict(left !== right ? direction(left, right) : absent ? 1 : -1));
        for (let position = left < right ? left : right; position > 0; position -= 1) {
            appendRow<Pairing | Verdict>(
                steps,
                new Pairing(this.member(step.left, position - 1), this.member(step.right, position - 1), step.argument),
            );
        }
    }
}

// The fields of a record stand in the order of their names.
function names(types: Types, step: Pairing): int32 {
    const left = types.argumentCount(step.left);
    const right = types.argumentCount(step.right);
    for (let position: uint32 = 0; position < left && position < right; position += 1) {
        const order = compareScalars(types.fieldName(step.left, position), types.fieldName(step.right, position));
        if (order !== 0) {
            return order;
        }
    }
    return direction(left, right);
}
