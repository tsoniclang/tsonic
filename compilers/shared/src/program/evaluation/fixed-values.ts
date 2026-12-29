// The value of an exported constant is part of the form of a module.
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import {
    AbsentConstant,
    AggregateConstant,
    CallableConstant,
    type Constant,
    type ConstantId,
    FilledConstant,
    ScalarConstant,
    TypeKeyConstant,
    StaticConstant,
    TextConstant,
} from "../../core/storage/constant.js";
import type { ExternalId, InstanceId } from "../../core/storage/key.js";
import { InstanceKey } from "../../core/storage/key.js";
import { issueLINK08 } from "../../diagnostics/codes.js";
import { chargeDependency } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { ConstantValue } from "../../names/declarations/symbol.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { ConstantHeader } from "../../signatures/types/publication.js";
import { Comparison, Sides } from "../../signatures/relations/counterpart.js";
import type { Span } from "../../source/span.js";
import { ModuleConstant } from "../../syntax/nodes/declaration.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import type { ProgramRows } from "../rows/program.js";
import type { Values } from "./values.js";

function sameTarget(left: InstanceId | ExternalId, right: InstanceId | ExternalId): boolean {
    if (is<Id<InstanceKey>>(left)) {
        return is<Id<InstanceKey>>(right) && left.position === right.position;
    }
    return !is<Id<InstanceKey>>(right) && left.position === right.position;
}

class Known {
    readonly rows: borrow<ProgramRows, rows>;
    readonly sides: borrow<Sides, sides>;

    constructor(rows: ProgramRows, sides: Sides) {
        this.rows = rows;
        this.sides = sides;
    }
}

class FixedValues {
    private comparison: Comparison;
    private lefts: IdList<Constant>;
    private rights: IdList<Constant>;

    constructor() {
        this.comparison = new Comparison();
        this.lefts = new IdList<Constant>();
        this.rights = new IdList<Constant>();
    }

    private ask(this: mut<FixedValues>, left: ConstantId, right: ConstantId): void {
        this.lefts.append(left);
        this.rights.append(right);
    }

    // The parts of the two go on the stack.
    private row(
        this: mut<FixedValues>,
        known: Known,
        left: Constant,
        right: Constant,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        const rows: borrow<ProgramRows> = known.rows;
        if (is<ScalarConstant>(left)) {
            return (
                is<ScalarConstant>(right) &&
                left.value.kind.same(right.value.kind) &&
                left.value.bits.same(right.value.bits)
            );
        }
        if (is<TextConstant>(left)) {
            return is<TextConstant>(right) && left.value === right.value;
        }
        if (is<AbsentConstant>(left)) {
            return is<AbsentConstant>(right);
        }
        if (is<CallableConstant>(left)) {
            return is<CallableConstant>(right) && sameTarget(left.target, right.target);
        }
        if (is<TypeKeyConstant>(left)) {
            return is<TypeKeyConstant>(right) && left.subject.same(right.subject);
        }
        if (is<StaticConstant>(left)) {
            return is<StaticConstant>(right) && left.term.same(right.term);
        }
        if (is<OpenNumber>(left)) {
            return is<OpenNumber>(right) && left.same(right);
        }
        if (is<AggregateConstant>(left)) {
            if (
                !is<AggregateConstant>(right) ||
                left.components.count !== right.components.count ||
                !this.comparison.same(known.sides, left.type, right.type, site, reports)
            ) {
                return false;
            }
            for (let slot: uint32 = 0; slot < left.components.count; slot += 1) {
                const own = rows.pool.at(left.components, slot);
                this.ask(own, rows.pool.at(right.components, slot));
            }
            return true;
        }
        if (
            !is<FilledConstant>(right) ||
            left.changes.count !== right.changes.count ||
            !this.comparison.same(known.sides, left.type, right.type, site, reports)
        ) {
            return false;
        }
        for (let slot: uint32 = 0; slot < left.changes.count; slot += 1) {
            const first = rows.pool.at(left.changes, slot);
            const second = rows.pool.at(right.changes, slot);
            const own = rows.changes.at(first);
            const other = rows.changes.at(second);
            if (own.position !== other.position) {
                return false;
            }
            this.ask(own.value, other.value);
        }
        return true;
    }

    // A difference of the types has its finding already.
    typed(
        this: mut<FixedValues>,
        sides: Sides,
        left: DeclarationId,
        right: DeclarationId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        const own = sides.headers.at(left);
        const other = sides.headers.at(right);
        return (
            is<ConstantHeader>(own) &&
            is<ConstantHeader>(other) &&
            this.comparison.same(sides, own.type, other.type, site, reports)
        );
    }

    same(
        this: mut<FixedValues>,
        known: Known,
        left: ConstantId,
        right: ConstantId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        const rows: borrow<ProgramRows> = known.rows;
        this.lefts.clear();
        this.rights.clear();
        this.ask(left, right);
        while (this.lefts.count() !== 0) {
            const own = this.lefts.pop();
            const other = this.rights.pop();
            if (!reports.admitWork(chargeDependency, 1, site)) {
                return false;
            }
            const first = rows.constants.at(own);
            const second = rows.constants.at(other);
            if (!this.row(known, first, second, site, reports)) {
                return false;
            }
        }
        return true;
    }

    // The public constants of the classes.
    members(this: mut<FixedValues>, known: Known, values: Values, reports: mut<Reports>): boolean {
        const sides: borrow<Sides> = known.sides;
        const bindings: borrow<Bindings> = sides.bindings;
        const syntax: borrow<Syntax> = bindings.syntax();
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            const id = bindings.declarationAt(position);
            const owner = bindings.parent(id);
            const data = syntax.production(bindings.definition(id));
            if (
                owner === null ||
                !is<ModuleConstant>(data) ||
                data.restricted ||
                !syntax.outlined(bindings.definition(id))
            ) {
                continue;
            }
            const name = bindings.nameNode(id);
            const target = sides.bindings.counterpart(owner);
            const other = target === null ? null : bindings.staticMember(target, name);
            const left = valueOf(sides.headers, values, id);
            const right = other === null ? null : valueOf(sides.headers, values, other);
            if (other === null || left === null || right === null) {
                continue;
            }
            const site = syntax.span(bindings.nameNode(other));
            if (!this.typed(sides, id, other, site, reports) || this.same(known, left, right, site, reports)) {
                continue;
            }
            if (
                reports.stopped() ||
                !reports.report(Finding.named(issueLINK08, site, spelling(syntax, name), syntax.span(name)))
            ) {
                return false;
            }
        }
        return true;
    }
}

function valueOf(headers: Headers, values: Values, id: DeclarationId): ConstantId | null {
    const position = headers.module(id);
    const value = position === null ? null : values.ready.lookup(position, 0);
    return value === null ? null : new Id<Constant>(value);
}

export function compareValues(
    bindings: Bindings,
    headers: Headers,
    rows: ProgramRows,
    values: Values,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    if (syntax.modules === syntax.formEnd()) {
        return true;
    }
    const sides = new Sides(bindings, headers);
    const known = new Known(rows, sides);
    let fixed = new FixedValues();
    for (let form = syntax.modules; form < syntax.formEnd(); form += 1) {
        const file = syntax.file(form);
        const target = syntax.file(syntax.inForce(form));
        for (let word: uint32 = 0; word < file.parsed.rows.words.count(); word += 1) {
            const name = new Id<string>(file.nameBase + word);
            const own = bindings.exportedValue(name);
            if (!is<ConstantValue>(own) || !syntax.outlined(bindings.definition(own.owner))) {
                continue;
            }
            const text = file.parsed.rows.words.key(word);
            const key = target.findName(text);
            const other = key === null ? null : bindings.exportedValue(key);
            const related = bindings.exportSite(name);
            const place = key === null ? null : bindings.exportSite(key);
            if (!is<ConstantValue>(other) || related === null || place === null) {
                continue;
            }
            const left = valueOf(headers, values, own.owner);
            const right = valueOf(headers, values, other.owner);
            const site = syntax.span(place);
            if (left === null || right === null || !fixed.typed(sides, own.owner, other.owner, site, reports)) {
                continue;
            }
            if (fixed.same(known, left, right, site, reports)) {
                continue;
            }
            if (reports.stopped()) {
                return false;
            }
            if (!reports.report(Finding.named(issueLINK08, site, text, syntax.span(related)))) {
                return false;
            }
        }
    }
    return fixed.members(known, values, reports) && !reports.hasErrors();
}
