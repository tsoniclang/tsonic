import { issueSYN03, issueSYN05 } from "../diagnostics/codes.js";
import { chargeParameter, chargeType } from "../diagnostics/charges.js";
import { type SyntaxForm, formBooleanType, formFalseArgument, formFunctionType, formGroupedType,
    formIntegerArgument, formMagnitude, formNegativeArgument, formNeverType, formNullType, formOriginField,
    formOriginMap, formSelfType, formSignatureInput, formStringType, formTrueArgument, formTypeApplication,
    formTypeHead, formTypeName, formTypeParameter, formTypeParameters, formUndefinedType, formUnionType,
    formVoidType } from "./forms.js";
import { type Expectation, type TypeProduction } from "../platform/vocabulary.js";
import { tokenAmp, tokenArrow, tokenBooleanType, tokenColon, tokenComma, tokenGreater, tokenInteger,
    tokenLBrace, tokenLParen, tokenLess, tokenMinus, tokenPipe, tokenRBrace, tokenRParen, tokenSemicolon,
    tokenVoid, tokenWord } from "./terminals.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { type mut, type uint32 } from "../platform/core.js";
import type { Completions } from "./events.js";
import { binding, failure, unsupported, keyword, memberBinding, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";

export function builtin(scanner: Scanner): SyntaxForm | null {
    if (scanner.kind().same(tokenVoid)) return formVoidType;
    if (scanner.kind().same(tokenBooleanType)) return formBooleanType;
    if (!scanner.kind().same(tokenWord) || scanner.decodedName() !== null) return null;
    if (scanner.wordIs("this")) return formSelfType;
    if (scanner.wordIs("string")) return formStringType;
    if (scanner.wordIs("never")) return formNeverType;
    if (scanner.wordIs("null")) return formNullType;
    if (scanner.wordIs("undefined")) return formUndefinedType;
    return null;
}

type AtomReader = (scanner: Scanner) => SyntaxForm | null;

function argumentForm(scanner: Scanner): SyntaxForm | null {
    if (scanner.kind().same(tokenMinus)) return formNegativeArgument;
    if (scanner.kind().same(tokenInteger)) return formIntegerArgument;
    if (keyword(scanner, "true")) return formTrueArgument;
    if (keyword(scanner, "false")) return formFalseArgument;
    return builtin(scanner);
}

class TypeParser {
    private scanner: mut<Scanner>;
    private events: mut<Completions>;
    private reports: mut<Reports>;
    private readonly production: TypeProduction;
    private readonly expected: Expectation;

    constructor(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>,
        production: TypeProduction, expected: Expectation) {
        this.scanner = scanner;
        this.events = events;
        this.reports = reports;
        this.production = production;
        this.expected = expected;
    }

    private next(this: mut<TypeParser>): boolean { return this.scanner.scan(this.reports); }

    private missing(this: mut<TypeParser>, expected: Expectation): boolean {
        return failure(this.scanner, this.reports, expected, this.production);
    }

    private map(this: mut<TypeParser>, depth: uint32): boolean {
        const start = this.scanner.start();
        const first = this.events.count();
        if (!this.reports.checkDepth(chargeType, depth, this.scanner.span()) || !this.next()) return false;
        while (!this.scanner.kind().same(tokenRBrace)) {
            const field = this.events.count();
            const name = this.scanner.span();
            if (!this.reports.admitNodes(chargeType, 3, name)
                || !memberBinding(this.scanner, this.events, this.reports)) return false;
            if (!this.scanner.kind().same(tokenColon)) return failure(this.scanner, this.reports, "Colon", "BindingName");
            if (!this.next() || !this.read(depth + 1)) return false;
            const end = this.events.lastEnd();
            this.events.close(formOriginField, this.scanner.range(name.start(), end), field);
            if (this.scanner.kind().same(tokenComma) || this.scanner.kind().same(tokenSemicolon)) {
                if (!this.next()) return false;
            } else if (!this.scanner.kind().same(tokenRBrace) && !this.scanner.lineBefore()) {
                return this.missing("RBrace");
            }
        }
        this.events.close(formOriginMap, this.scanner.range(start, this.scanner.end()), first);
        return this.next();
    }

    private signature(this: mut<TypeParser>, first: uint32, start: uint32, depth: uint32): boolean {
        while (!this.scanner.kind().same(tokenRParen)) {
            const input = this.events.count();
            const name = this.scanner.span();
            if (!this.reports.admitNodes(chargeParameter, 3, name)
                || !binding(this.scanner, this.events, this.reports)) return false;
            if (!this.scanner.kind().same(tokenColon)) return failure(this.scanner, this.reports, "Colon", "Parameters");
            if (!this.next() || !this.read(depth)) return false;
            const end = this.events.lastEnd();
            this.events.close(formSignatureInput, this.scanner.range(name.start(), end), input);
            if (!this.scanner.kind().same(tokenComma)) break;
            if (!this.next()) return false;
        }
        if (!this.scanner.kind().same(tokenRParen)) return failure(this.scanner, this.reports, "RParen", "Parameters");
        if (!this.next()) return false;
        if (!this.scanner.kind().same(tokenArrow)) return failure(this.scanner, this.reports, "Arrow", "Result");
        if (!this.next() || !this.read(depth)) return false;
        const end = this.events.lastEnd();
        this.events.close(formFunctionType, this.scanner.range(start, end), first);
        return true;
    }

    private parentheses(this: mut<TypeParser>, depth: uint32): boolean {
        const start = this.scanner.start();
        const first = this.events.count();
        if (!this.reports.enter(chargeType, depth, this.scanner.span()) || !this.next()) return false;
        if (this.scanner.kind().same(tokenRParen)) return this.signature(first, start, depth + 1);
        if (word(this.scanner.kind())) {
            const next = this.scanner.followingWord();
            if (next !== null && next.terminal.same(tokenColon)) return this.signature(first, start, depth + 1);
        }
        if (!this.read(depth + 1)) return false;
        if (!this.scanner.kind().same(tokenRParen)) return this.missing("RParen");
        const inside = this.events.at(first).form();
        this.events.close(formGroupedType, this.scanner.range(start, this.scanner.end()), first);
        if (!this.next()) return false;
        if (this.scanner.kind().same(tokenArrow) && this.events.count() - first === 2
            && !inside.same(formVoidType) && !inside.same(formNullType)) {
            return failure(this.scanner, this.reports, "Colon", "Parameters");
        }
        return true;
    }

    private application(this: mut<TypeParser>, first: uint32, start: uint32, depth: uint32): boolean {
        if (!this.reports.enter(chargeType, depth, this.scanner.span()) || !this.next()) return false;
        while (true) {
            if (!this.reports.admitNodes(chargeType, 1, this.scanner.span()) || !this.argument(depth + 1)) return false;
            if (!this.scanner.kind().same(tokenComma)) break;
            if (!this.next()) return false;
            if (this.scanner.kind().same(tokenGreater)) break;
        }
        if (!this.scanner.kind().same(tokenGreater)) return this.missing("Greater");
        this.events.close(formTypeApplication, this.scanner.range(start, this.scanner.end()), first);
        return this.next();
    }

    private named(this: mut<TypeParser>, role: SyntaxForm, depth: uint32): boolean {
        const span = this.scanner.span();
        const first = this.events.count();
        const decoded = this.scanner.decodedName();
        if (!this.next()) return false;
        if (this.scanner.kind().same(tokenLess) && !this.scanner.lineBefore()) {
            this.events.text(formTypeHead, span, decoded);
            return this.application(first, span.start(), depth);
        }
        this.events.text(role, span, decoded);
        return true;
    }

    bound(this: mut<TypeParser>, depth: uint32): boolean {
        return this.named(formTypeHead, depth);
    }

    private atom(this: mut<TypeParser>, depth: uint32, primitive: SyntaxForm | null): boolean {
        const token = this.scanner.kind();
        if (token.same(tokenLBrace)) return this.map(depth);
        if (token.same(tokenLParen)) return this.parentheses(depth);
        if (primitive === null) {
            if (!token.same(tokenWord) || reserved(this.scanner)) {
                if (word(token)) return unsupported(this.scanner, this.reports, this.production);
                return failure(this.scanner, this.reports, this.expected, this.production);
            }
            return this.named(formTypeName, depth);
        }
        if (!primitive.same(formNegativeArgument)) {
            this.events.leaf(primitive, this.scanner.span());
            return this.next();
        }
        const first = this.events.count();
        const span = this.scanner.span();
        if (!this.reports.admitNodes(chargeType, 1, span) || !this.next()) return false;
        if (!this.scanner.kind().same(tokenInteger)) return this.missing("Type");
        this.events.leaf(formMagnitude, this.scanner.span());
        this.events.close(formNegativeArgument, this.scanner.range(span.start(), this.scanner.end()), first);
        return this.next();
    }

    read(this: mut<TypeParser>, depth: uint32): boolean {
        return this.alternatives(depth, scanner => builtin(scanner));
    }

    argument(this: mut<TypeParser>, depth: uint32): boolean {
        return this.alternatives(depth, scanner => argumentForm(scanner));
    }

    private alternatives(this: mut<TypeParser>, depth: uint32, read: AtomReader): boolean {
        const first = this.events.count();
        const start = this.scanner.start();
        let union = this.scanner.kind().same(tokenPipe);
        if (union && (!this.reports.admitNodes(chargeType, 1, this.scanner.span()) || !this.next())) return false;
        while (true) {
            const head = this.scanner.span();
            const primitive = read(this.scanner);
            if (!this.atom(depth, primitive)) return false;
            if (union && this.events.at(this.events.count() - 1).form().same(formFunctionType)) {
                this.reports.report(Finding.difference(issueSYN03, head, null, "Type", "LParen"));
                return false;
            }
            if (!this.scanner.kind().same(tokenPipe)) break;
            if (!this.reports.admitNodes(chargeType, union ? 1 : 2, this.scanner.span()) || !this.next()) return false;
            union = true;
        }
        if (union) {
            const end = this.events.lastEnd();
            this.events.close(formUnionType, this.scanner.range(start, end), first);
        }
        return true;
    }
}

export function readType(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>,
    production: TypeProduction, depth: uint32): boolean {
    let parser = new TypeParser(scanner, events, reports, production, "Type");
    return parser.read(depth);
}

export function readResult(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>, depth: uint32): boolean {
    let parser = new TypeParser(scanner, events, reports, "Result", "Result");
    return parser.read(depth);
}

export function readTypeArgument(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>, depth: uint32): boolean {
    let parser = new TypeParser(scanner, events, reports, "Expression", "Type");
    return parser.argument(depth);
}

export function readBound(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>,
    production: TypeProduction, depth: uint32): boolean {
    let parser = new TypeParser(scanner, events, reports, production, "Type");
    return parser.bound(depth);
}

export function typeParameters(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const start = scanner.start();
    const first = events.count();
    if (!reports.enter(chargeType, 0, scanner.span()) || !scanner.scan(reports)) return false;
    while (true) {
        const name = scanner.span();
        if (builtin(scanner) !== null) {
            if (reports.report(Finding.expectedName(issueSYN05, name, null, "BindingName", scanner.spelling()))) scanner.scan(reports);
            return false;
        }
        if (!reports.admitNodes(chargeType, 2, name) || !binding(scanner, events, reports)) return false;
        const parameter = events.count() - 1;
        if (keyword(scanner, "extends")) {
            if (!scanner.scan(reports)) return false;
            if (scanner.kind().same(tokenAmp) && !scanner.scan(reports)) return false;
            while (true) {
                if (!scanner.kind().same(tokenWord) || reserved(scanner) || builtin(scanner) !== null) {
                    return failure(scanner, reports, "Type", "Constraint");
                }
                if (!reports.admitNodes(chargeType, 1, scanner.span()) || !readBound(scanner, events, reports, "Bound", 1)) return false;
                if (!scanner.kind().same(tokenAmp)) break;
                if (!scanner.scan(reports)) return false;
            }
        }
        const end = events.lastEnd();
        events.close(formTypeParameter, scanner.range(name.start(), end), parameter);
        if (!scanner.kind().same(tokenComma)) break;
        if (!scanner.scan(reports)) return false;
        if (scanner.kind().same(tokenGreater)) break;
    }
    if (!scanner.kind().same(tokenGreater)) return failure(scanner, reports, "Greater", "Parameters");
    events.close(formTypeParameters, scanner.range(start, scanner.end()), first);
    return scanner.scan(reports);
}
