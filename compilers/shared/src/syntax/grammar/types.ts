import {
    NameRole,
    valueNameRole,
    typeNameRole,
    typeHeadName,
    Primitive,
    primitiveSelfType,
    primitiveVoidType,
    primitiveBooleanType,
    primitiveStringType,
    primitiveNeverType,
    primitiveNullType,
    StaticAtom,
    openExtent,
    staticIntegerArgument,
    staticMagnitude,
    staticTrueArgument,
    staticFalseArgument,
} from "../tokens/leaves.js";
import {
    signatureParameter,
    sequenceEntries,
    sequenceEntry,
    sequenceTypeParameters,
    sequenceRecord,
    sequenceRecordField,
} from "../tokens/declaration-roles.js";
import { parameter as signatureInput } from "../events/declaration-data.js";
import {
    sequence,
    signature,
    groupedType,
    application,
    arrayType,
    negativeArgument,
    qualifiedType,
    unionType,
    typeParameter,
} from "../events/type-data.js";
import { FunctionType } from "../nodes/type-syntax.js";
import { issueSYN03, issueSYN05 } from "../../diagnostics/codes.js";
import { chargeParameter, chargeType } from "../../diagnostics/dimensions.js";
import { type Expectation, type TypeProduction } from "../../platform/vocabulary.js";
import {
    tokenAmp,
    tokenArrow,
    tokenAssign,
    tokenBooleanType,
    tokenColon,
    tokenComma,
    tokenDot,
    tokenGreater,
    tokenInteger,
    tokenLBrace,
    tokenLBracket,
    tokenLParen,
    tokenLess,
    tokenMinus,
    tokenPipe,
    tokenRBrace,
    tokenRBracket,
    tokenRParen,
    tokenSemicolon,
    tokenVoid,
    tokenWord,
} from "../tokens/terminals.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { Children, type Completions } from "../events/events.js";
import {
    binding,
    failure,
    unsupported,
    keyword,
    memberBinding,
    readPointedName,
    selection,
    reserved,
    word,
} from "./grammar.js";
import type { Scanner } from "../tokens/scan.js";

export function builtin(scanner: Scanner): Primitive | null {
    if (scanner.kind().same(tokenVoid)) {
        return primitiveVoidType;
    }
    if (scanner.kind().same(tokenBooleanType)) {
        return primitiveBooleanType;
    }
    if (!scanner.kind().same(tokenWord) || scanner.decodedName() !== null) {
        return null;
    }
    if (scanner.wordIs("this")) {
        return primitiveSelfType;
    }
    if (scanner.wordIs("string")) {
        return primitiveStringType;
    }
    if (scanner.wordIs("never")) {
        return primitiveNeverType;
    }
    if (scanner.wordIs("null")) {
        return primitiveNullType;
    }
    return null;
}

class Negative implements ImplicitlyCopyable {}
type Atom = Primitive | StaticAtom | Negative;

type AtomReader = (scanner: Scanner) => Atom | null;

// Where a union starts: its first row and its place in the text.
class Beginning implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly start: uint32;

    constructor(first: uint32, start: uint32) {
        this.first = first;
        this.start = start;
    }
}

function argumentForm(scanner: Scanner): Atom | null {
    if (scanner.kind().same(tokenMinus)) {
        return new Negative();
    }
    if (scanner.kind().same(tokenInteger)) {
        return staticIntegerArgument;
    }
    if (keyword(scanner, "true")) {
        return staticTrueArgument;
    }
    if (keyword(scanner, "false")) {
        return staticFalseArgument;
    }
    return builtin(scanner);
}

export type ReadExpression = (
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
) => boolean;

class TypeParser {
    private scanner: mut<Scanner, scanner>;
    private events: mut<Completions, events>;
    private reports: mut<Reports, reports>;
    private readonly production: TypeProduction;
    private readonly expected: Expectation;
    // A member of a bound at this depth has no parentheses.
    private bare: uint32 | null;

    constructor(
        scanner: mut<Scanner>,
        events: mut<Completions>,
        reports: mut<Reports>,
        production: TypeProduction,
        expected: Expectation,
    ) {
        this.scanner = scanner;
        this.events = events;
        this.reports = reports;
        this.production = production;
        this.expected = expected;
        this.bare = null;
    }

    private next(this: mut<TypeParser>): boolean {
        return this.scanner.scan(this.reports);
    }

    private missing(this: mut<TypeParser>, expected: Expectation): boolean {
        return failure(this.scanner, this.reports, expected, this.production);
    }

    // `{ name: T }` with one field at least.
    private record(this: mut<TypeParser>, depth: uint32): boolean {
        const start = this.scanner.start();
        const first = this.events.count();
        if (!this.reports.checkDepth(chargeType, depth, this.scanner.span()) || !this.next()) {
            return false;
        }
        while (true) {
            const field = this.events.count();
            const name = this.scanner.span();
            if (
                !this.reports.admitNodes(chargeType, 3, name) ||
                !memberBinding(this.scanner, this.events, this.reports)
            ) {
                return false;
            }
            if (!this.scanner.kind().same(tokenColon)) {
                return failure(this.scanner, this.reports, "Colon", "BindingName");
            }
            if (!this.next() || !this.read(depth + 1)) {
                return false;
            }
            const end = this.events.lastEnd();
            const data = sequence(new Children(this.events, field), sequenceRecordField);
            this.events.close(data, this.scanner.range(name.start(), end), field);
            if (this.scanner.kind().same(tokenComma) || this.scanner.kind().same(tokenSemicolon)) {
                if (!this.next()) {
                    return false;
                }
            } else if (!this.scanner.kind().same(tokenRBrace) && !this.scanner.lineBefore()) {
                return this.missing("RBrace");
            }
            if (this.scanner.kind().same(tokenRBrace)) {
                break;
            }
        }
        const data = sequence(new Children(this.events, first), sequenceRecord);
        this.events.close(data, this.scanner.range(start, this.scanner.end()), first);
        return this.next();
    }

    private signature(this: mut<TypeParser>, first: uint32, start: uint32, depth: uint32): boolean {
        while (!this.scanner.kind().same(tokenRParen)) {
            const input = this.events.count();
            const name = this.scanner.span();
            if (
                !this.reports.admitNodes(chargeParameter, 3, name) ||
                !binding(this.scanner, this.events, this.reports)
            ) {
                return false;
            }
            if (!this.scanner.kind().same(tokenColon)) {
                return failure(this.scanner, this.reports, "Colon", "Parameters");
            }
            if (!this.next() || !this.read(depth)) {
                return false;
            }
            const end = this.events.lastEnd();
            const data = signatureInput(new Children(this.events, input), signatureParameter);
            this.events.close(data, this.scanner.range(name.start(), end), input);
            if (!this.scanner.kind().same(tokenComma)) {
                break;
            }
            if (!this.next()) {
                return false;
            }
        }
        if (!this.scanner.kind().same(tokenRParen)) {
            return failure(this.scanner, this.reports, "RParen", "Parameters");
        }
        if (!this.next()) {
            return false;
        }
        if (!this.scanner.kind().same(tokenArrow)) {
            return failure(this.scanner, this.reports, "Arrow", "Result");
        }
        if (!this.next() || !this.read(depth)) {
            return false;
        }
        const end = this.events.lastEnd();
        const data = signature(new Children(this.events, first));
        this.events.close(data, this.scanner.range(start, end), first);
        return true;
    }

    private parentheses(this: mut<TypeParser>, depth: uint32): boolean {
        const start = this.scanner.start();
        const first = this.events.count();
        if (!this.reports.enter(chargeType, depth, this.scanner.span()) || !this.next()) {
            return false;
        }
        if (this.scanner.kind().same(tokenRParen)) {
            return this.signature(first, start, depth + 1);
        }
        if (word(this.scanner.kind())) {
            const next = this.scanner.followingWord();
            if (next !== null && next.terminal.same(tokenColon)) {
                return this.signature(first, start, depth + 1);
            }
        }
        if (!this.read(depth + 1)) {
            return false;
        }
        if (!this.scanner.kind().same(tokenRParen)) {
            return this.missing("RParen");
        }
        const inside = this.events.at(first).data;
        const data = groupedType(new Children(this.events, first));
        this.events.close(data, this.scanner.range(start, this.scanner.end()), first);
        if (!this.next()) {
            return false;
        }
        if (
            this.scanner.kind().same(tokenArrow) &&
            this.events.count() - first === 2 &&
            !(is<Primitive>(inside) && (inside.same(primitiveVoidType) || inside.same(primitiveNullType)))
        ) {
            return failure(this.scanner, this.reports, "Colon", "Parameters");
        }
        return true;
    }

    // `[A & B, _]`, one entry for each argument of a type constructor.
    private entries(this: mut<TypeParser>, depth: uint32): boolean {
        const first = this.events.count();
        const start = this.scanner.start();
        if (!this.reports.enter(chargeType, depth, this.scanner.span()) || !this.next()) {
            return false;
        }
        while (!this.scanner.kind().same(tokenRBracket)) {
            const entry = this.events.count();
            const place = this.scanner.span();
            if (!this.reports.admitNodes(chargeType, 1, place)) {
                return false;
            }
            const open = keyword(this.scanner, "_");
            if (open ? !this.next() : !this.bounds(depth + 1)) {
                return false;
            }
            const end = open ? place.end() : this.events.lastEnd();
            const data = sequence(new Children(this.events, entry), sequenceEntry);
            this.events.close(data, this.scanner.range(place.start(), end), entry);
            if (!this.scanner.kind().same(tokenComma)) {
                break;
            }
            if (!this.next()) {
                return false;
            }
        }
        if (!this.scanner.kind().same(tokenRBracket)) {
            return this.missing("RBracket");
        }
        const data = sequence(new Children(this.events, first), sequenceEntries);
        this.events.close(data, this.scanner.range(start, this.scanner.end()), first);
        return this.next();
    }

    private application(this: mut<TypeParser>, first: uint32, start: uint32, depth: uint32, listed: boolean): boolean {
        if (!this.reports.enter(chargeType, depth, this.scanner.span()) || !this.next()) {
            return false;
        }
        while (true) {
            if (!this.reports.admitNodes(chargeType, 1, this.scanner.span())) {
                return false;
            }
            const list = listed && this.scanner.kind().same(tokenLBracket);
            if (list ? !this.entries(depth + 1) : !this.argument(depth + 1)) {
                return false;
            }
            if (!this.scanner.kind().same(tokenComma)) {
                break;
            }
            if (!this.next()) {
                return false;
            }
            if (this.scanner.kind().same(tokenGreater)) {
                break;
            }
        }
        if (!this.scanner.kind().same(tokenGreater)) {
            return this.missing("Greater");
        }
        const data = application(new Children(this.events, first));
        this.events.close(data, this.scanner.range(start, this.scanner.end()), first);
        return this.next();
    }

    private named(this: mut<TypeParser>, role: NameRole, depth: uint32): boolean {
        const first = this.events.count();
        const bare = this.bare;
        const listed = bare !== null && bare === depth && keyword(this.scanner, "typefn");
        const name = readPointedName(this.scanner, this.reports, this.production);
        if (name === null) {
            return false;
        }
        const span = name.span;
        const decoded = name.text;
        if (this.scanner.kind().same(tokenLess) && !this.scanner.lineBefore()) {
            this.events.text(typeHeadName, span, decoded);
            return this.application(first, span.start(), depth, listed);
        }
        // The first member of a union in a bound is a type like the others.
        const member = this.scanner.kind().same(tokenPipe);
        this.events.text(member ? typeNameRole : role, span, decoded);
        return true;
    }

    bound(this: mut<TypeParser>, depth: uint32): boolean {
        return this.scanner.kind().same(tokenLBrace) ? this.record(depth) : this.named(typeHeadName, depth);
    }

    // Primitive heads of a scalar union use exactly the same syntax as later members.
    private limit(this: mut<TypeParser>, depth: uint32, primitive: Primitive | null): boolean {
        this.bare = depth;
        if (this.scanner.kind().same(tokenPipe) || primitive !== null) {
            return this.read(depth);
        }
        const first = this.events.count();
        const start = this.scanner.start();
        if (!this.bound(depth)) {
            return false;
        }
        if (!this.scanner.kind().same(tokenPipe)) {
            return true;
        }
        return (
            this.reports.admitNodes(chargeType, 2, this.scanner.span()) &&
            this.next() &&
            this.arms(new Beginning(first, start), depth, scanner => builtin(scanner), true)
        );
    }

    // The bounds of a type parameter or of an entry, with `&` between them.
    bounds(this: mut<TypeParser>, depth: uint32): boolean {
        const outer = this.bare;
        const joined = this.scanner.kind().same(tokenAmp);
        if (joined && !this.next()) {
            return false;
        }
        let free = !joined && this.scanner.kind().same(tokenPipe);
        while (true) {
            const primitive = builtin(this.scanner);
            if (
                this.scanner.kind().same(tokenLBrace) ||
                (primitive !== null && (primitive.same(primitiveBooleanType) || primitive.same(primitiveStringType)))
            ) {
                free = true;
            }
            if (!free && (!this.scanner.kind().same(tokenWord) || reserved(this.scanner) || primitive !== null)) {
                return failure(this.scanner, this.reports, "Type", "Constraint");
            }
            if (!this.reports.admitNodes(chargeType, 1, this.scanner.span()) || !this.limit(depth, primitive)) {
                return false;
            }
            free = false;
            if (!this.scanner.kind().same(tokenAmp)) {
                break;
            }
            if (!this.next()) {
                return false;
            }
        }
        this.bare = outer;
        return true;
    }

    private nameStart(this: mut<TypeParser>): boolean {
        const token = this.scanner.kind();
        if (token.same(tokenWord) && !reserved(this.scanner)) {
            return true;
        }
        if (word(token)) {
            return unsupported(this.scanner, this.reports, this.production);
        }
        return failure(this.scanner, this.reports, this.expected, this.production);
    }

    private atom(this: mut<TypeParser>, depth: uint32, primitive: Atom | null): boolean {
        const token = this.scanner.kind();
        if (token.same(tokenLBrace)) {
            return this.record(depth);
        }
        const bare = this.bare;
        if (token.same(tokenLParen) && (bare === null || bare !== depth)) {
            return this.parentheses(depth);
        }
        if (primitive === null) {
            return this.nameStart() && this.named(typeNameRole, depth);
        }
        if (!is<Negative>(primitive)) {
            this.events.leaf(primitive, this.scanner.span());
            return this.next();
        }
        const first = this.events.count();
        const span = this.scanner.span();
        if (!this.reports.admitNodes(chargeType, 1, span) || !this.next()) {
            return false;
        }
        if (!this.scanner.kind().same(tokenInteger)) {
            return this.missing("Type");
        }
        this.events.leaf(staticMagnitude, this.scanner.span());
        const data = negativeArgument(new Children(this.events, first));
        this.events.close(data, this.scanner.range(span.start(), this.scanner.end()), first);
        return this.next();
    }

    // The extents after an element. All of them belong to one array type. After `new` the first one needs a number.
    private extents(this: mut<TypeParser>, depth: uint32, read: ReadExpression | null): boolean {
        if (!this.bracket()) {
            return true;
        }
        const element = this.events.at(this.events.count() - 1);
        const first = this.events.count() - element.width;
        const start = element.span.start();
        let inner = depth;
        let end = start;
        if (!this.reports.enter(chargeType, depth, this.scanner.span())) {
            return false;
        }
        while (this.bracket()) {
            inner += 1;
            const bracket = this.scanner.span();
            if (!this.reports.enter(chargeType, inner, bracket) || !this.next()) {
                return false;
            }
            const open = !(read !== null && inner === depth + 1) && this.scanner.kind().same(tokenRBracket);
            if (open) {
                this.events.leaf(openExtent, this.scanner.range(bracket.start(), this.scanner.end()));
            } else if (read !== null && !this.scanner.kind().same(tokenRBracket) && !this.simpleExtent()) {
                if (!read(this.scanner, this.events, this.reports, inner)) {
                    return false;
                }
            } else if (!this.argument(inner)) {
                return false;
            }
            if (!this.scanner.kind().same(tokenRBracket)) {
                return this.missing("RBracket");
            }
            end = this.scanner.end();
            if (!this.next()) {
                return false;
            }
        }
        const data = arrayType(new Children(this.events, first), read !== null);
        this.events.close(data, this.scanner.range(start, end), first);
        return true;
    }

    // Keep direct names and integer literals in the same form in types and constructions.
    private simpleExtent(this: mut<TypeParser>): boolean {
        const kind = this.scanner.kind();
        if (!kind.same(tokenWord) && !kind.same(tokenInteger)) {
            return false;
        }
        const saved = this.scanner.bookmark();
        const direct = this.scanner.preview() && this.scanner.kind().same(tokenRBracket);
        this.scanner.restore(saved);
        return direct;
    }

    private bracket(): boolean {
        return this.scanner.kind().same(tokenLBracket) && !this.scanner.lineBefore();
    }

    // One type without alternatives, with the extents that follow it.
    array(this: mut<TypeParser>, depth: uint32, read: ReadExpression): boolean {
        const primitive = builtin(this.scanner);
        return this.atom(depth, primitive) && this.extents(depth, read);
    }

    read(this: mut<TypeParser>, depth: uint32): boolean {
        return this.alternatives(depth, scanner => builtin(scanner));
    }

    argument(this: mut<TypeParser>, depth: uint32): boolean {
        // A single qualifier can still denote a type. A longer path is a succession of value selections.
        if (this.scanner.kind().same(tokenWord)) {
            const saved = this.scanner.bookmark();
            const pointed = this.scanner.preview() && this.scanner.kind().same(tokenDot);
            const path =
                pointed &&
                this.scanner.preview() &&
                word(this.scanner.kind()) &&
                this.scanner.preview() &&
                this.scanner.kind().same(tokenDot);
            this.scanner.restore(saved);
            if (path) {
                return this.path(depth);
            }
        }
        return this.alternatives(depth, scanner => argumentForm(scanner));
    }

    private path(this: mut<TypeParser>, depth: uint32): boolean {
        if (!this.reports.admitNodes(chargeType, 1, this.scanner.span())) {
            return false;
        }
        this.events.text(valueNameRole, this.scanner.span(), this.scanner.decodedName());
        if (!this.next()) {
            return false;
        }
        let level = depth;
        while (this.scanner.kind().same(tokenDot)) {
            level += 1;
            if (
                !this.reports.checkDepth(chargeType, level, this.scanner.span()) ||
                !selection(this.scanner, this.events, this.reports)
            ) {
                return false;
            }
        }
        return true;
    }

    private alternatives(this: mut<TypeParser>, depth: uint32, read: AtomReader): boolean {
        const beginning = new Beginning(this.events.count(), this.scanner.start());
        const union = this.scanner.kind().same(tokenPipe);
        if (union && (!this.reports.admitNodes(chargeType, 1, this.scanner.span()) || !this.next())) {
            return false;
        }
        return this.arms(beginning, depth, read, union);
    }

    private qualify(this: mut<TypeParser>, first: uint32, start: uint32): boolean {
        if (!this.reports.admitNodes(chargeType, 1, this.scanner.span())) {
            return false;
        }
        while (this.scanner.kind().same(tokenAmp)) {
            if (!this.next() || !this.reports.admitNodes(chargeType, 1, this.scanner.span())) {
                return false;
            }
            if (!this.nameStart()) {
                return false;
            }
            const name = readPointedName(this.scanner, this.reports, this.production);
            if (name === null) {
                return false;
            }
            this.events.text(typeHeadName, name.span, name.text);
        }
        const data = qualifiedType(new Children(this.events, first));
        const end = this.events.lastEnd();
        this.events.close(data, this.scanner.range(start, end), first);
        return true;
    }

    // The members from here on. `begun` says whether it is a union already.
    private arms(
        this: mut<TypeParser>,
        beginning: Beginning,
        depth: uint32,
        read: AtomReader,
        begun: boolean,
    ): boolean {
        let union = begun;
        while (true) {
            const first = this.events.count();
            const head = this.scanner.span();
            const primitive = read(this.scanner);
            const sized = !is<StaticAtom | Negative>(primitive);
            if (!this.atom(depth, primitive) || (sized && !this.extents(depth, null))) {
                return false;
            }
            if (union && is<FunctionType>(this.events.at(this.events.count() - 1).data)) {
                this.reports.report(Finding.difference(issueSYN03, head, null, "Type", "LParen"));
                return false;
            }
            if (sized && this.scanner.kind().same(tokenAmp) && !this.qualify(first, head.start())) {
                return false;
            }
            if (!this.scanner.kind().same(tokenPipe)) {
                break;
            }
            if (!this.reports.admitNodes(chargeType, union ? 1 : 2, this.scanner.span()) || !this.next()) {
                return false;
            }
            union = true;
        }
        if (union) {
            const end = this.events.lastEnd();
            const data = unionType(new Children(this.events, beginning.first));
            this.events.close(data, this.scanner.range(beginning.start, end), beginning.first);
        }
        return true;
    }
}

export function readType(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    production: TypeProduction,
    depth: uint32,
): boolean {
    let parser = new TypeParser(scanner, events, reports, production, "Type");
    return parser.read(depth);
}

// The type of `new T[4]()`.
export function readArray(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
    read: ReadExpression,
): boolean {
    let parser = new TypeParser(scanner, events, reports, "Expression", "Type");
    return parser.array(depth, read);
}

export function readResult(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
): boolean {
    let parser = new TypeParser(scanner, events, reports, "Result", "Result");
    return parser.read(depth);
}

export function readTypeArgument(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
): boolean {
    let parser = new TypeParser(scanner, events, reports, "Expression", "Type");
    return parser.argument(depth);
}

export function readBound(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    production: TypeProduction,
    depth: uint32,
): boolean {
    let parser = new TypeParser(scanner, events, reports, production, "Type");
    return parser.bound(depth);
}

// Only the parameters of a type can have a default. A call finds those of a function.
export function typeParameters(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    defaults: boolean,
    reports: mut<Reports>,
): boolean {
    const start = scanner.start();
    const first = events.count();
    if (!reports.enter(chargeType, 0, scanner.span()) || !scanner.scan(reports)) {
        return false;
    }
    while (true) {
        const name = scanner.span();
        if (builtin(scanner) !== null) {
            if (reports.report(Finding.expectedName(issueSYN05, name, null, "BindingName", scanner.spelling()))) {
                scanner.scan(reports);
            }
            return false;
        }
        if (!reports.admitNodes(chargeType, 2, name) || !binding(scanner, events, reports)) {
            return false;
        }
        const parameter = events.count() - 1;
        if (keyword(scanner, "extends")) {
            if (!scanner.scan(reports)) {
                return false;
            }
            let parser = new TypeParser(scanner, events, reports, "Bound", "Type");
            if (!parser.bounds(1)) {
                return false;
            }
        }
        const defaulted = defaults && scanner.kind().same(tokenAssign);
        if (defaulted && (!scanner.scan(reports) || !readTypeArgument(scanner, events, reports, 1))) {
            return false;
        }
        const end = events.lastEnd();
        const data = typeParameter(new Children(events, parameter), defaulted);
        events.close(data, scanner.range(name.start(), end), parameter);
        if (!scanner.kind().same(tokenComma)) {
            break;
        }
        if (!scanner.scan(reports)) {
            return false;
        }
        if (scanner.kind().same(tokenGreater)) {
            break;
        }
    }
    if (!scanner.kind().same(tokenGreater)) {
        return failure(scanner, reports, "Greater", "Parameters");
    }
    const data = sequence(new Children(events, first), sequenceTypeParameters);
    events.close(data, scanner.range(start, scanner.end()), first);
    return scanner.scan(reports);
}
