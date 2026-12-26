// The types of a file for all targets and of the file in force. Two types are the same if they differ only in declarations
// that stand for each other.
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Declaration, type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { DeclaredType } from "../../names/declarations/symbol.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { children } from "../../types/relations/substitution.js";
import type { Types } from "../../types/formation/formation.js";
import type { LoanPath, ResultBinding } from "../../types/rows/origins.js";
import { declaredField, type StepId } from "../../types/domains/steps.js";
import type { Headers } from "../contracts/completed.js";
import { Application, ClassType, ConstructorType, InterfaceType, LibraryType, Primitive, RecordType, SelfType, Signature, StaticCalculation, StaticValue,
    type TypeId, type TypeRow, UnionType, Variable, Wildcard } from "../../types/rows/type-rows.js";

export class Counterparts {
    // By a declaration of a file for all targets, the one of the file in force, and the other way round.
    private forward: PairIndex;
    private backward: PairIndex;

    constructor(bindings: Bindings) {
        this.forward = new PairIndex();
        this.backward = new PairIndex();
        const syntax = bindings.syntax();
        for (let form = syntax.modules; form < syntax.formEnd(); form += 1) this.collect(bindings, form, true);
        // A type that is not exported stands for the one with its name.
        for (let form = syntax.modules; form < syntax.formEnd(); form += 1) this.collect(bindings, form, false);
    }

    private collect(this: mut<Counterparts>, bindings: Bindings, form: uint32, exported: boolean): void {
        const syntax = bindings.syntax();
        const file = syntax.file(form);
        const other = syntax.file(syntax.inForce(form));
        for (let word: uint32 = 0; word < file.parsed.rows.words.count(); word += 1) {
            const own = new Id<string>(file.nameBase + word);
            const type = exported ? bindings.exportedType(own) : bindings.localType(own);
            if (!is<DeclaredType>(type) || !syntax.outlined(type.site) || this.of(type.owner) !== null) continue;
            const name = other.findName(file.parsed.rows.words.key(word));
            if (name === null) continue;
            const target = exported ? bindings.exportedType(name) : bindings.localType(name);
            if (is<DeclaredType>(target)) this.join(type.owner, target.owner);
        }
    }

    // Two declarations on one side never stand for the same one on the other.
    private join(this: mut<Counterparts>, form: DeclarationId, target: DeclarationId): void {
        if (this.backward.insert(target.position, 0, form.position) === null) this.forward.insert(form.position, 0, target.position);
    }

    of(form: DeclarationId): DeclarationId | null {
        const position = this.forward.lookup(form.position, 0);
        return position === null ? null : new Id<Declaration>(position);
    }
}

class Pair implements ImplicitlyCopyable {
    readonly left: TypeId;
    readonly right: TypeId;

    constructor(left: TypeId, right: TypeId) {
        this.left = left;
        this.right = right;
    }
}

const different: uint32 = 0;
const alike: uint32 = 1;
const waiting: uint32 = 2;

// Everything that is known about the two sides. It does not change while they are compared.
export class Sides {
    readonly bindings: borrow<Bindings, bindings>;
    readonly headers: borrow<Headers, headers>;
    readonly counterparts: borrow<Counterparts, counterparts>;

    constructor(bindings: Bindings, headers: Headers, counterparts: Counterparts) {
        this.bindings = bindings;
        this.headers = headers;
        this.counterparts = counterparts;
    }
}

// The left side is always that of the file for all targets.
export class Comparison {
    // The types of the file for all targets that something compared has named.
    named: IdList<Declaration>;
    // Two functions whose own type parameters stand for each other.
    private left: DeclarationId | null;
    private right: DeclarationId | null;
    private known: PairIndex;
    private lefts: IdList<TypeRow>;
    private rights: IdList<TypeRow>;

    constructor() {
        this.named = new IdList<Declaration>();
        this.left = null;
        this.right = null;
        this.known = new PairIndex();
        this.lefts = new IdList<TypeRow>();
        this.rights = new IdList<TypeRow>();
    }

    within(this: mut<Comparison>, left: DeclarationId | null, right: DeclarationId | null): void {
        this.left = left;
        this.right = right;
        this.known = new PairIndex();
    }

    declaration(this: mut<Comparison>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        const own = this.left;
        const other = this.right;
        if (own !== null && other !== null && own.same(left)) return other.same(right);
        const target = sides.counterparts.of(left);
        if (target === null) return left.same(right);
        if (!target.same(right)) return false;
        this.named.append(left);
        return true;
    }

    private answer(pair: Pair): uint32 {
        return pair.left.same(pair.right) ? alike : this.known.lookup(pair.left.position, pair.right.position) ?? waiting;
    }

    private ask(this: mut<Comparison>, pair: Pair): void {
        this.lefts.append(pair.left);
        this.rights.append(pair.right);
    }

    same(this: mut<Comparison>, sides: Sides, left: TypeId, right: TypeId, site: Span, reports: mut<Reports>): boolean {
        const question = new Pair(left, right);
        this.ask(question);
        while (this.lefts.count() !== 0) {
            const last = this.lefts.count() - 1;
            const pair = new Pair(this.lefts.at(last), this.rights.at(last));
            if (this.answer(pair) === waiting) {
                if (!reports.admitWork(chargeRelation, 1, site)) return false;
                const result = this.decide(sides, pair, site, reports);
                if (reports.stopped()) return false;
                if (result === waiting) continue;
                this.known.insert(pair.left.position, pair.right.position, result);
            }
            this.lefts.truncate(last);
            this.rights.truncate(last);
        }
        return this.answer(question) === alike;
    }

    // Everything that this pair waits for is asked at once.
    private decide(this: mut<Comparison>, sides: Sides, pair: Pair, site: Span, reports: mut<Reports>): uint32 {
        const left = sides.headers.types().at(pair.left).shape;
        const right = sides.headers.types().at(pair.right).shape;
        if (!this.head(sides, pair)) return different;
        if (is<UnionType>(left)) return this.union(sides, pair, left.alternatives.count, site, reports);
        let result = alike;
        if (is<Signature>(left) && is<Signature>(right)) result = this.join(result, new Pair(left.result, right.result));
        if (is<Application>(left) && is<Application>(right)) result = this.join(result, new Pair(left.head, right.head));
        const inputs = children(left);
        const others = children(right);
        if (inputs === null || others === null) return result;
        for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
            const inner = new Pair(sides.headers.types().argument(inputs, slot), sides.headers.types().argument(others, slot));
            result = this.join(result, inner);
        }
        return result;
    }

    // A pair that is not decided yet goes on top, so the caller must not take the top away while the answer is `waiting`.
    private join(this: mut<Comparison>, before: uint32, pair: Pair): uint32 {
        if (before === different) return different;
        const next = this.answer(pair);
        if (next === waiting) this.ask(pair);
        return next === alike ? before : next;
    }

    // The order of the alternatives depends on the table of types. No two alternatives of a side are the same.
    private union(this: mut<Comparison>, sides: Sides, pair: Pair, count: uint32, site: Span, reports: mut<Reports>): uint32 {
        let result = alike;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (!reports.admitWork(chargeRelation, count, site)) return different;
            const own = sides.headers.types().alternative(pair.left, slot);
            const next = this.alternative(sides, own, pair.right, count);
            if (next === different) return different;
            if (next === waiting) result = waiting;
        }
        return result;
    }

    private alternative(this: mut<Comparison>, sides: Sides, left: TypeId, union: TypeId, count: uint32): uint32 {
        let open = false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const pair = new Pair(left, sides.headers.types().alternative(union, slot));
            const known = this.answer(pair);
            if (known === alike) return alike;
            if (known === different || !this.head(sides, pair)) continue;
            this.ask(pair);
            open = true;
        }
        return open ? waiting : different;
    }

    // Everything about the two types except for the types inside of them.
    private head(this: mut<Comparison>, sides: Sides, pair: Pair): boolean {
        const left = sides.headers.types().at(pair.left).shape;
        const right = sides.headers.types().at(pair.right).shape;
        if (is<Primitive>(left)) return is<Primitive>(right) && left.domain.same(right.domain);
        if (is<Wildcard>(left)) return is<Wildcard>(right);
        if (is<SelfType>(left)) return is<SelfType>(right) && this.declaration(sides, left.owner, right.owner);
        if (is<Variable>(left)) {
            return is<Variable>(right) && left.position === right.position && this.declaration(sides, left.declaration, right.declaration);
        }
        if (is<ConstructorType>(left)) {
            return is<ConstructorType>(right) && left.arity === right.arity && this.declaration(sides, left.declaration, right.declaration);
        }
        if (is<StaticCalculation>(left)) {
            if (!is<StaticCalculation>(right) || !left.domain.same(right.domain)) return false;
            if (left.parameter === null) return right.parameter === null && left.site === right.site;
            return right.parameter !== null && left.slot === right.slot && this.declaration(sides, left.declaration, right.declaration);
        }
        if (is<StaticValue>(left)) {
            return is<StaticValue>(right) && left.domain.same(right.domain) && left.bits.low === right.bits.low
                && left.bits.high === right.bits.high;
        }
        if (is<ClassType>(left)) {
            return is<ClassType>(right) && left.actuals.count === right.actuals.count
                && this.declaration(sides, left.declaration, right.declaration);
        }
        if (is<InterfaceType>(left)) {
            return is<InterfaceType>(right) && left.actuals.count === right.actuals.count
                && this.declaration(sides, left.declaration, right.declaration);
        }
        if (is<LibraryType>(left)) return is<LibraryType>(right) && left.family.same(right.family);
        if (is<Application>(left)) return is<Application>(right) && left.actuals.count === right.actuals.count;
        if (is<UnionType>(left)) return is<UnionType>(right) && left.alternatives.count === right.alternatives.count;
        if (is<RecordType>(left)) return is<RecordType>(right) && left.names.set === right.names.set;
        const types: borrow<Types> = sides.headers.types();
        return is<Signature>(right) && this.passing(sides, pair, left.inputs.count, right.inputs.count)
            && this.binding(sides, types.binding(left.binding), types.binding(right.binding));
    }

    private passing(sides: Sides, pair: Pair, count: uint32, other: uint32): boolean {
        if (count !== other) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (!sides.headers.types().parameterAccess(pair.left, slot).same(sides.headers.types().parameterAccess(pair.right, slot))) return false;
        }
        return true;
    }

    // Where the loans of a result come from. The order follows that of the fields, which can differ.
    private binding(this: mut<Comparison>, sides: Sides, left: ResultBinding, right: ResultBinding): boolean {
        if (!left.access.same(right.access) || left.count() !== right.count()) return false;
        for (let slot: uint32 = 0; slot < left.count(); slot += 1) {
            let found = false;
            for (let other: uint32 = 0; !found && other < right.count(); other += 1) found = this.origin(sides, left, slot, right, other);
            if (!found) return false;
        }
        return true;
    }

    private origin(this: mut<Comparison>, sides: Sides, left: ResultBinding, slot: uint32, right: ResultBinding, other: uint32): boolean {
        const width = left.at(slot).fieldCount();
        if (!left.at(slot).agrees(right.at(other))) return false;
        for (let depth: uint32 = 0; depth < width; depth += 1) {
            if (!this.step(sides, left.field(slot, depth), right.field(other, depth))) return false;
        }
        return true;
    }

    // A name of a record is the same step in both forms. The types of its fields are compared with the record.
    private step(this: mut<Comparison>, sides: Sides, left: StepId, right: StepId): boolean {
        const field = declaredField(left);
        const other = declaredField(right);
        return field === null || other === null ? left.same(right) : this.field(sides, field, other);
    }

    private field(this: mut<Comparison>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        if (left.same(right)) return true;
        const bindings: borrow<Bindings> = sides.bindings;
        const owner = bindings.parent(left);
        const other = bindings.parent(right);
        if (owner === null || other === null) throw new Error("Field without a class");
        const syntax: borrow<Syntax> = bindings.syntax();
        return !owner.same(other) && this.declaration(sides, owner, other)
            && spelling(syntax, bindings.nameNode(left)) === spelling(syntax, bindings.nameNode(right));
    }

    // The loans that a value of the class has inside, by the fields that hold them.
    loans(this: mut<Comparison>, sides: Sides, left: DeclarationId, right: DeclarationId): boolean {
        const types: borrow<Types> = sides.headers.types();
        const count: uint32 = types.layouts.pathCount(left) ?? 0;
        const others: uint32 = types.layouts.pathCount(right) ?? 0;
        if (count !== others) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            let found = false;
            for (let other: uint32 = 0; !found && other < others; other += 1) {
                found = this.path(sides, types.layouts.path(left, slot), types.layouts.path(right, other));
            }
            if (!found) return false;
        }
        return true;
    }

    private path(this: mut<Comparison>, sides: Sides, left: LoanPath, right: LoanPath): boolean {
        const slot = left.slot;
        const other = right.slot;
        if (slot === null || other === null) {
            if (slot !== null || other !== null) return false;
        } else if (slot !== other) return false;
        if (!left.access.same(right.access) || !left.shape.same(right.shape)
            || left.fields.count() !== right.fields.count()) return false;
        for (let depth: uint32 = 0; depth < left.fields.count(); depth += 1) {
            if (!this.step(sides, left.fields.at(depth), right.fields.at(depth))) return false;
        }
        return true;
    }
}
