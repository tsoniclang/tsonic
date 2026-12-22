import { chargeExpression, chargeStatement, chargeType } from "../diagnostics/charges.js";
import { type SyntaxForm, formBlock, formBreak, formCatch, formCatchParameter, formConst, formContinue,
    formExpressionStatement, formFinally, formFor, formForUpdate, formIf, formLet, formModuleConstant, formReturn,
    formThrow, formTry, formUninitializedLet, formUsing, formWhile, formYield } from "./forms.js";
import { type Production } from "../platform/vocabulary.js";
import { tokenAssign, tokenColon, tokenEnd, tokenLBrace, tokenLParen, tokenRBrace, tokenRParen, tokenSemicolon } from "./terminals.js";
import { issueSYN12 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { createList, rowCount } from "../platform/list.js";
import { assignment } from "./operator-forms.js";
import { type Completions } from "./events.js";
import { type Pending, readExpression } from "./expressions.js";
import { startsExpression } from "./operands.js";
import { binding, failure, unsupported, keyword, word } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { readType } from "./types.js";

function statementProduction(form: SyntaxForm): Production {
    if (form.same(formUsing)) return "Using";
    if (form.same(formThrow)) return "Throw";
    if (form.same(formYield)) return "Yield";
    if (form.same(formBreak)) return "Break";
    if (form.same(formContinue)) return "Continue";
    if (form.same(formReturn)) return "Return";
    if (form.same(formExpressionStatement)) return "ExpressionStatement";
    if (form.same(formTry)) return "Try";
    if (form.same(formFinally)) return "Finally";
    if (form.same(formCatch)) return "Catch";
    if (form.same(formIf)) return "If";
    if (form.same(formFor)) return "For";
    if (form.same(formWhile)) return "While";
    if (form.same(formLet) || form.same(formConst) || form.same(formUninitializedLet)
        || form.same(formForUpdate) || form.same(formModuleConstant)) return "Local";
    throw new Error("Unexpected statement production");
}

function usingDeclaration(scanner: mut<Scanner>): boolean {
    if (!keyword(scanner, "using")) return false;
    const next = scanner.followingWord();
    return next !== null && !next.lineBefore && word(next.terminal);
}

class Start implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly start: uint32;
    readonly keywordEnd: uint32;

    constructor(first: uint32, start: uint32, keywordEnd: uint32) {
        this.first = first;
        this.start = start;
        this.keywordEnd = keywordEnd;
    }
}

class Body {
    private scanner: mut<Scanner>;
    private events: mut<Completions>;
    private reports: mut<Reports>;
    braces: uint32;

    constructor(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>) {
        this.scanner = scanner;
        this.events = events;
        this.reports = reports;
        this.braces = 0;
    }

    private next(this: mut<Body>): boolean { return this.scanner.scan(this.reports); }

    private start(): Start {
        return new Start(this.events.count(), this.scanner.start(), this.scanner.end());
    }

    private close(this: mut<Body>, form: SyntaxForm, mark: Start): void {
        const end = mark.first === this.events.count() ? mark.keywordEnd : this.events.lastEnd();
        this.events.close(form, this.scanner.range(mark.start, end), mark.first);
    }

    private terminated(this: mut<Body>, form: SyntaxForm, mark: Start): boolean {
        if (this.scanner.kind().same(tokenSemicolon)) {
            this.events.close(form, this.scanner.range(mark.start, this.scanner.end()), mark.first);
            return this.next();
        }
        const boundary = this.scanner.lineBefore() || this.scanner.kind().same(tokenEnd)
            || (!form.same(formModuleConstant) && this.scanner.kind().same(tokenRBrace));
        if (!boundary) return failure(this.scanner, this.reports, "Semicolon", statementProduction(form));
        this.close(form, mark);
        return true;
    }

    private expression(this: mut<Body>, depth: uint32): boolean {
        let pending = createList<Pending>();
        while (readExpression(this.scanner, this.events, depth, pending, this.reports)) {
            const count = rowCount(pending);
            if (count === 0) return true;
            // A block arrow suspends its surrounding expression until the closing brace.
            if (!this.nestedBlock(depth + count)) return false;
        }
        return false;
    }

    private update(this: mut<Body>, depth: uint32, mark: Start): boolean {
        if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span()) || !this.expression(depth)) return false;
        const operator = assignment(this.scanner.kind());
        if (operator === null) return true;
        if (!this.reports.admitNodes(chargeExpression, 1, this.scanner.span()) || !this.next()) return false;
        if (!this.expression(depth)) return false;
        this.close(operator, mark);
        return true;
    }

    private local(this: mut<Body>, depth: uint32): SyntaxForm | null {
        const constant = keyword(this.scanner, "const");
        const site = this.scanner.span();
        if (!this.reports.admitNodes(chargeStatement, 2, site) || !this.next()) return null;
        if (!binding(this.scanner, this.events, this.reports)) return null;
        const annotated = this.scanner.kind().same(tokenColon);
        if (annotated) {
            if (!this.reports.admitNodes(chargeType, 1, this.scanner.span()) || !this.next()) return null;
            if (!readType(this.scanner, this.events, this.reports, "Local", depth)) return null;
        }
        if (this.scanner.kind().same(tokenAssign)) {
            if (!this.next() || !this.expression(depth)) return null;
            return constant ? formConst : formLet;
        }
        if (annotated && !constant) return formUninitializedLet;
        failure(this.scanner, this.reports, "Assign", "Local");
        return null;
    }

    constant(this: mut<Body>, start: uint32): boolean {
        const mark = new Start(this.events.count(), start, this.scanner.end());
        return this.local(0) !== null && this.terminated(formModuleConstant, mark);
    }

    private usingBinding(this: mut<Body>, depth: uint32): boolean {
        if (!this.reports.admitNodes(chargeStatement, 2, this.scanner.span()) || !this.next()) return false;
        if (!binding(this.scanner, this.events, this.reports)) return false;
        if (!this.scanner.kind().same(tokenAssign)) return failure(this.scanner, this.reports, "Assign", "Using");
        return this.next() && this.expression(depth);
    }

    private returned(this: mut<Body>, depth: uint32): boolean {
        if (this.scanner.lineBefore()) {
            if (!startsExpression(this.scanner) || usingDeclaration(this.scanner)) return true;
            this.reports.report(Finding.plain(issueSYN12, this.scanner.span(), null));
            return false;
        }
        const token = this.scanner.kind();
        if (token.same(tokenSemicolon) || token.same(tokenRBrace) || token.same(tokenEnd)) return true;
        return this.expression(depth);
    }

    private transfer(this: mut<Body>, form: SyntaxForm, depth: uint32): boolean {
        const mark = this.start();
        if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span()) || !this.next()) return false;
        if (form.same(formReturn)) {
            if (!this.returned(depth)) return false;
        } else if (form.same(formThrow) || form.same(formYield)) {
            if (this.scanner.lineBefore() || !startsExpression(this.scanner)) {
                return failure(this.scanner, this.reports, "Expression", statementProduction(form));
            }
            if (!this.expression(depth)) return false;
        }
        return this.terminated(form, mark);
    }

    private simple(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (usingDeclaration(this.scanner)) return this.usingBinding(depth) && this.terminated(formUsing, mark);
        if (keyword(this.scanner, "let") || keyword(this.scanner, "const")) {
            const form = this.local(depth);
            return form !== null && this.terminated(form, mark);
        }
        if (keyword(this.scanner, "return")) return this.transfer(formReturn, depth);
        if (keyword(this.scanner, "throw")) return this.transfer(formThrow, depth);
        if (keyword(this.scanner, "yield")) return this.transfer(formYield, depth);
        if (keyword(this.scanner, "break")) return this.transfer(formBreak, depth);
        if (keyword(this.scanner, "continue")) return this.transfer(formContinue, depth);
        if (!startsExpression(this.scanner)) {
            if (!this.scanner.kind().same(tokenEnd)) return unsupported(this.scanner, this.reports, "Block");
            return failure(this.scanner, this.reports, "RBrace", "Block");
        }
        return this.update(depth, mark) && this.terminated(formExpressionStatement, mark);
    }

    block(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        this.braces += 1;
        if (!this.next()) return false;
        while (!this.scanner.kind().same(tokenRBrace)) {
            if (!this.statement(depth)) return false;
        }
        this.events.close(formBlock, this.scanner.range(mark.start, this.scanner.end()), mark.first);
        this.braces -= 1;
        return true;
    }

    private nestedBlock(this: mut<Body>, depth: uint32): boolean {
        return this.reports.enter(chargeStatement, depth, this.scanner.span()) && this.block(depth + 1) && this.next();
    }

    private protectedBlock(this: mut<Body>, depth: uint32, form: SyntaxForm): boolean {
        if (!this.scanner.kind().same(tokenLBrace)) {
            return failure(this.scanner, this.reports, "LBrace", statementProduction(form));
        }
        return this.nestedBlock(depth);
    }

    private clause(this: mut<Body>, depth: uint32, form: SyntaxForm): boolean {
        const mark = this.start();
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span()) || !this.next()) return false;
        if (form.same(formCatch) && this.scanner.kind().same(tokenLParen)) {
            if (!this.next()) return false;
            const parameter = this.scanner.span();
            if (!this.reports.admitNodes(chargeStatement, 2, parameter)
                || !binding(this.scanner, this.events, this.reports)) return false;
            if (!this.scanner.kind().same(tokenRParen)) return failure(this.scanner, this.reports, "RParen", "Catch");
            this.events.close(formCatchParameter, parameter, mark.first);
            if (!this.next()) return false;
        }
        if (!this.protectedBlock(depth + 1, form)) return false;
        this.close(form, mark);
        return true;
    }

    private protection(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span()) || !this.next()) return false;
        if (!this.protectedBlock(depth + 1, formTry)) return false;
        const handler = keyword(this.scanner, "catch");
        if (handler && !this.clause(depth + 1, formCatch)) return false;
        if (keyword(this.scanner, "finally")) {
            if (!this.clause(depth + 1, formFinally)) return false;
        } else if (!handler) return failure(this.scanner, this.reports, "CatchOrFinally", "Try");
        this.close(formTry, mark);
        return true;
    }

    private initializer(this: mut<Body>, depth: uint32): boolean {
        if (this.scanner.kind().same(tokenSemicolon)) return this.next();
        const mark = this.start();
        let form = formExpressionStatement;
        if (keyword(this.scanner, "const") || keyword(this.scanner, "let")) {
            const local = this.local(depth);
            if (local === null) return false;
            form = local;
        } else {
            if (!startsExpression(this.scanner)) return failure(this.scanner, this.reports, "Expression", "For");
            if (!this.update(depth, mark)) return false;
        }
        if (!this.scanner.kind().same(tokenSemicolon)) return failure(this.scanner, this.reports, "Semicolon", "For");
        return this.terminated(form, mark);
    }

    private forHeader(this: mut<Body>, depth: uint32): boolean {
        if (!this.initializer(depth)) return false;
        if (!this.scanner.kind().same(tokenSemicolon) && !this.expression(depth)) return false;
        if (!this.scanner.kind().same(tokenSemicolon)) return failure(this.scanner, this.reports, "Semicolon", "For");
        if (!this.next()) return false;
        if (this.scanner.kind().same(tokenRParen)) return true;
        const mark = this.start();
        if (!startsExpression(this.scanner)) return failure(this.scanner, this.reports, "Expression", "For");
        if (!this.update(depth, mark)) return false;
        this.close(formForUpdate, mark);
        return true;
    }

    private child(this: mut<Body>, depth: uint32, form: SyntaxForm): boolean {
        const token = this.scanner.kind();
        if (token.same(tokenRBrace) || token.same(tokenEnd) || keyword(this.scanner, "else")) {
            return failure(this.scanner, this.reports, "Statement", statementProduction(form));
        }
        if (keyword(this.scanner, "let") || keyword(this.scanner, "const") || usingDeclaration(this.scanner)) {
            return failure(this.scanner, this.reports, "LBrace", statementProduction(form));
        }
        return this.statement(depth);
    }

    private control(this: mut<Body>, depth: uint32, form: SyntaxForm): boolean {
        const mark = this.start();
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span()) || !this.next()) return false;
        if (!this.scanner.kind().same(tokenLParen)) {
            return failure(this.scanner, this.reports, "LParen", statementProduction(form));
        }
        if (!this.next()) return false;
        if (form.same(formFor)) {
            if (!this.forHeader(depth + 1)) return false;
        } else if (!this.expression(depth + 1)) return false;
        if (!this.scanner.kind().same(tokenRParen)) {
            return failure(this.scanner, this.reports, "RParen", statementProduction(form));
        }
        if (!this.next() || !this.child(depth + 1, form)) return false;
        if (form.same(formIf) && keyword(this.scanner, "else")) {
            if (!this.next() || !this.child(depth + 1, form)) return false;
        }
        this.close(form, mark);
        return true;
    }

    private statement(this: mut<Body>, depth: uint32): boolean {
        if (this.scanner.kind().same(tokenLBrace)) return this.nestedBlock(depth);
        if (keyword(this.scanner, "if")) return this.control(depth, formIf);
        if (keyword(this.scanner, "while")) return this.control(depth, formWhile);
        if (keyword(this.scanner, "for")) return this.control(depth, formFor);
        if (keyword(this.scanner, "try")) return this.protection(depth);
        return this.simple(depth);
    }
}

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): uint32 {
    let body = new Body(scanner, events, reports);
    return body.block(0) ? 0 : body.braces;
}

export function readConstant(scanner: mut<Scanner>, events: mut<Completions>, start: uint32, reports: mut<Reports>): uint32 | null {
    let body = new Body(scanner, events, reports);
    return body.constant(start) ? null : body.braces;
}
