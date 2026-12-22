import { chargeExpression, chargeStatement, chargeType } from "../diagnostics/charges.js";
import { type SyntaxForm, formArrow, formBlock, formBreak, formCatch, formCatchParameter, formConst, formContinue,
    formExpressionStatement, formFinally, formFor, formForUpdate, formIf, formLet, formModuleConstant, formReturn,
    formThrow, formTry, formUninitializedLet, formUsing, formWhile, formYield } from "./forms.js";
import { type Production } from "../platform/vocabulary.js";
import { tokenAssign, tokenColon, tokenEnd, tokenLBrace, tokenLParen, tokenRBrace, tokenRParen, tokenSemicolon } from "./terminals.js";
import { issueSYN12 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import { assignment } from "./operator-forms.js";
import { type Completions } from "./events.js";
import { type Operator, readExpression, startsExpression } from "./expressions.js";
import { binding, failure, keyword, word } from "./grammar.js";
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

class Point implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 12) throw new Error("Unknown statement continuation");
        this.code = code;
    }

    same(other: Point): boolean { return this.code === other.code; }
}

const complete = new Point(0);
const blockChild = new Point(1);
const controlChild = new Point(2);
const alternativeChild = new Point(3);
const afterThen = new Point(4);
const closeControl = new Point(5);
const forInitializer = new Point(6);
const readTest = new Point(7);
const afterTest = new Point(8);
const afterUpdate = new Point(9);
const statementEnd = new Point(10);
const expressionStep = new Point(11);
const handlerStep = new Point(12);

function declaration(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, constant: boolean,
    reports: mut<Reports>): SyntaxForm | null {
    const site = scanner.span();
    if (!reports.admitNodes(chargeStatement, 2, site) || !scanner.scan(reports)) return null;
    if (!binding(scanner, events, reports)) return null;
    const annotated = scanner.kind().same(tokenColon);
    if (annotated) {
        if (!reports.admitNodes(chargeType, 1, scanner.span()) || !scanner.scan(reports)) return null;
        if (!readType(scanner, events, reports, "Local", depth)) return null;
    }
    if (scanner.kind().same(tokenAssign)) {
        if (!scanner.scan(reports)) return null;
        return constant ? formConst : formLet;
    } else {
        if (constant || !annotated) {
            failure(scanner, reports, "Assign", "Local", false);
            return null;
        }
        return formUninitializedLet;
    }
}

class Enclosing implements ImplicitlyCopyable {
    readonly kind: SyntaxForm;
    readonly depth: uint32;
    readonly first: uint32;
    readonly start: uint32;
    readonly resume: Point;

    constructor(kind: SyntaxForm, depth: uint32, first: uint32, start: uint32, resume: Point) {
        this.kind = kind;
        this.depth = depth;
        this.first = first;
        this.start = start;
        this.resume = resume;
    }
}

class Statement {
    readonly resume: Point;
    readonly depth: uint32;
    readonly first: uint32;
    readonly start: uint32;
    readonly keywordEnd: uint32;
    readonly form: SyntaxForm;
    update: SyntaxForm | null;

    constructor(resume: Point, depth: uint32, first: uint32, start: uint32, keywordEnd: uint32, form: SyntaxForm) {
        this.update = null;
        this.resume = resume;
        this.depth = depth;
        this.first = first;
        this.start = start;
        this.keywordEnd = keywordEnd;
        this.form = form;
    }
}

class Expression {
    readonly resume: Point;
    readonly depth: uint32;
    operators: List<Operator>;

    constructor(depth: uint32, resume: Point) {
        this.operators = createList<Operator>();
        this.depth = depth;
        this.resume = resume;
    }
}

class Protected {
    readonly resume: Point;
    readonly depth: uint32;
    readonly first: uint32;
    readonly start: uint32;
    clause: SyntaxForm | null;
    clauseStart: uint32;
    clauseFirst: uint32;

    constructor(depth: uint32, first: uint32, start: uint32, resume: Point) {
        this.resume = resume;
        this.clause = null;
        this.clauseStart = 0;
        this.clauseFirst = 0;
        this.depth = depth;
        this.first = first;
        this.start = start;
    }
}

function usingDeclaration(scanner: mut<Scanner>): boolean {
    if (!keyword(scanner, "using")) return false;
    const next = scanner.followingWord();
    return next !== null && !next.lineBefore && word(next.terminal);
}

class Body {
    private point: Point;
    private enclosing: List<Enclosing>;
    private statements: List<Statement>;
    private expressions: List<Expression>;
    private protectedStatements: List<Protected> | null;
    braces: uint32;

    constructor() {
        this.point = complete;
        this.enclosing = createList<Enclosing>();
        this.statements = createList<Statement>();
        this.expressions = createList<Expression>();
        this.protectedStatements = null;
        this.braces = 0;
    }

    private expression(this: mut<Body>, depth: uint32, resume: Point): void {
        appendRow(this.expressions, new Expression(depth, resume));
        this.point = expressionStep;
    }

    private statement(this: mut<Body>, scanner: mut<Scanner>, events: mut<Completions>, depth: uint32,
        resume: Point, declarationStart: uint32 | null, reports: mut<Reports>): boolean {
        const site = scanner.span();
        const start = declarationStart ?? site.start();
        const first = events.count();
        const ordinary = resume.same(blockChild) || resume.same(afterThen) || resume.same(closeControl);
        const constant = keyword(scanner, "const");
        let form: SyntaxForm;
        let expression = false;
        if (ordinary && usingDeclaration(scanner)) {
            if (!reports.admitNodes(chargeStatement, 2, site) || !scanner.scan(reports)
                || !binding(scanner, events, reports)) return false;
            if (!scanner.kind().same(tokenAssign)) return failure(scanner, reports, "Assign", "Using", false);
            if (!scanner.scan(reports)) return false;
            form = formUsing;
            expression = true;
        } else if (ordinary && (keyword(scanner, "throw") || keyword(scanner, "yield"))) {
            form = keyword(scanner, "throw") ? formThrow : formYield;
            if (!reports.admitNodes(chargeStatement, 1, site) || !scanner.scan(reports)) return false;
            if (scanner.lineBefore() || !startsExpression(scanner)) return failure(scanner, reports, "Expression", statementProduction(form), false);
            expression = true;
        } else if (!resume.same(afterUpdate) && (constant || keyword(scanner, "let"))) {
            const local = declaration(scanner, events, depth, constant, reports);
            if (local === null) return false;
            form = resume.same(complete) ? formModuleConstant : local;
            expression = !local.same(formUninitializedLet);
        } else if (ordinary && (keyword(scanner, "break") || keyword(scanner, "continue"))) {
            form = keyword(scanner, "break") ? formBreak : formContinue;
            if (!reports.admitNodes(chargeStatement, 1, site) || !scanner.scan(reports)) return false;
        } else {
            const returned = ordinary && keyword(scanner, "return");
            if (!returned && !startsExpression(scanner)) {
                if (!ordinary) return failure(scanner, reports, "Expression", "For", false);
                return failure(scanner, reports, "RBrace", "Block", !scanner.kind().same(tokenEnd));
            }
            if (!reports.admitNodes(chargeStatement, 1, site)) return false;
            if (returned && !scanner.scan(reports)) return false;
            if (returned && scanner.lineBefore() && startsExpression(scanner) && !usingDeclaration(scanner)) {
                reports.report(Finding.plain(issueSYN12, scanner.span(), null));
                return false;
            }
            expression = !returned || (!scanner.lineBefore() && !scanner.kind().same(tokenSemicolon)
                && !scanner.kind().same(tokenRBrace) && !scanner.kind().same(tokenEnd));
            form = returned ? formReturn : resume.same(afterUpdate) ? formForUpdate : formExpressionStatement;
        }
        appendRow(this.statements, new Statement(resume, depth, first, start, site.end(), form));
        if (expression) this.expression(depth, statementEnd);
        else this.point = statementEnd;
        return true;
    }

    private finish(this: mut<Body>, scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
        let current = editLast(this.statements);
        const token = scanner.kind();
        const form = current.form;
        if (current.update !== null) {
            const updateEnd = events.lastEnd();
            events.close(current.update, scanner.range(current.start, updateEnd), current.first);
        } else if (form.same(formExpressionStatement) || form.same(formForUpdate)) {
            const update = assignment(token);
            if (update !== null) {
                if (!reports.admitNodes(chargeExpression, 1, scanner.span()) || !scanner.scan(reports)) return false;
                current.update = update;
                const depth = current.depth;
                this.expression(depth, statementEnd);
                return true;
            }
        }
        const explicit = token.same(tokenSemicolon) && !current.resume.same(afterUpdate);
        if (!current.resume.same(afterUpdate) && !explicit) {
            if (current.resume.same(readTest)) return failure(scanner, reports, "Semicolon", "For", false);
            if (!scanner.lineBefore() && !token.same(tokenEnd) && (!token.same(tokenRBrace) || current.resume.same(complete))) {
                return failure(scanner, reports, "Semicolon", statementProduction(form), false);
            }
        }
        const end = explicit ? scanner.end() : current.first === events.count() ? current.keywordEnd
            : events.lastEnd();
        events.close(form, scanner.range(current.start, end), current.first);
        this.point = popRow(this.statements).resume;
        return !explicit || scanner.scan(reports);
    }

    private block(this: mut<Body>, scanner: mut<Scanner>, events: Completions, depth: uint32, resume: Point, reports: mut<Reports>): boolean {
        appendRow(this.enclosing, new Enclosing(formBlock, depth, events.count(), scanner.start(), resume));
        this.point = blockChild;
        this.braces += 1;
        return scanner.scan(reports);
    }

    private protectedBlock(this: mut<Body>, scanner: mut<Scanner>, events: Completions, depth: uint32,
        form: SyntaxForm, reports: mut<Reports>): boolean {
        if (!scanner.kind().same(tokenLBrace)) return failure(scanner, reports, "LBrace", statementProduction(form), false);
        return reports.enter(chargeStatement, depth, scanner.span()) && this.block(scanner, events, depth + 1, handlerStep, reports);
    }

    private handler(this: mut<Body>, scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
        if (this.protectedStatements === null) throw new Error("Missing protected statement");
        let frames: mut<List<Protected>> = this.protectedStatements;
        let frame = editLast(frames);
        const end = events.lastEnd();
        if (frame.clause !== null) events.close(frame.clause, scanner.range(frame.clauseStart, end), frame.clauseFirst);
        const clause = frame.clause === null && keyword(scanner, "catch") ? formCatch
            : (frame.clause === null || !frame.clause.same(formFinally)) && keyword(scanner, "finally") ? formFinally : null;
        if (clause === null) {
            if (frame.clause === null) return failure(scanner, reports, "CatchOrFinally", "Try", false);
            events.close(formTry, scanner.range(frame.start, end), frame.first);
            this.point = popRow(frames).resume;
            return true;
        }
        frame.clause = clause;
        frame.clauseStart = scanner.start();
        frame.clauseFirst = events.count();
        if (!reports.enter(chargeStatement, frame.depth, scanner.span()) || !scanner.scan(reports)) return false;
        if (clause.same(formCatch) && scanner.kind().same(tokenLParen)) {
            if (!scanner.scan(reports)) return false;
            const parameter = scanner.span();
            if (!reports.admitNodes(chargeStatement, 2, parameter) || !binding(scanner, events, reports)) return false;
            if (!scanner.kind().same(tokenRParen)) return failure(scanner, reports, "RParen", "Catch", false);
            events.close(formCatchParameter, parameter, frame.clauseFirst);
            if (!scanner.scan(reports)) return false;
        }
        const depth = frame.depth + 1;
        return this.protectedBlock(scanner, events, depth, clause, reports);
    }

    private current(): Enclosing {
        return rowAt(this.enclosing, rowCount(this.enclosing) - 1);
    }

    read(this: mut<Body>, scanner: mut<Scanner>, events: mut<Completions>, start: uint32 | null, reports: mut<Reports>): boolean {
        if (start === null) {
            if (!this.block(scanner, events, 0, complete, reports)) return false;
        } else if (!this.statement(scanner, events, 0, complete, start, reports)) return false;
        while (!this.point.same(complete)) {
            if (this.point.same(expressionStep)) {
                let frame = editLast(this.expressions);
                if (!readExpression(scanner, events, frame.depth, frame.operators, reports)) return false;
                const pending = rowCount(frame.operators);
                if (pending === 0) this.point = popRow(this.expressions).resume;
                else {
                    const open = rowAt(frame.operators, pending - 1).form;
                    if (!scanner.kind().same(tokenLBrace) || open === null || !open.same(formArrow)) {
                        throw new Error("Expected suspended arrow");
                    }
                    const active = frame.depth + pending;
                    if (!reports.enter(chargeStatement, active, scanner.span())
                        || !this.block(scanner, events, active + 1, expressionStep, reports)) return false;
                }
            } else if (this.point.same(statementEnd)) {
                if (!this.finish(scanner, events, reports)) return false;
            } else if (this.point.same(handlerStep)) {
                if (!this.handler(scanner, events, reports)) return false;
            } else {
                const frame = this.current();
                if (this.point.same(blockChild) && scanner.kind().same(tokenRBrace)) {
                    events.close(formBlock, scanner.range(frame.start, scanner.end()), frame.first);
                    this.point = popRow(this.enclosing).resume;
                    this.braces -= 1;
                    if (!this.point.same(complete) && !scanner.scan(reports)) return false;
                } else if (this.point.same(blockChild) || this.point.same(controlChild) || this.point.same(alternativeChild)) {
                    if (!this.child(scanner, events, frame, reports)) return false;
                } else if (!this.control(scanner, events, frame, reports)) return false;
            }
        }
        return true;
    }

    private control(this: mut<Body>, scanner: mut<Scanner>, events: mut<Completions>, frame: owned<Enclosing>,
        reports: mut<Reports>): boolean {
        if (frame.kind.same(formBlock)) throw new Error("Expected control statement");
        const depth = frame.depth;
        if (this.point.same(forInitializer)) {
            this.point = readTest;
            if (scanner.kind().same(tokenSemicolon)) return scanner.scan(reports);
            return this.statement(scanner, events, depth, readTest, null, reports);
        }
        if (this.point.same(readTest)) {
            if (!frame.kind.same(formFor) || !scanner.kind().same(tokenSemicolon)) this.expression(depth, afterTest);
            else this.point = afterTest;
            return true;
        }
        if (this.point.same(afterTest) && frame.kind.same(formFor)) {
            if (!scanner.kind().same(tokenSemicolon)) return failure(scanner, reports, "Semicolon", "For", false);
            if (!scanner.scan(reports)) return false;
            this.point = afterUpdate;
            if (scanner.kind().same(tokenRParen)) return true;
            return this.statement(scanner, events, depth, afterUpdate, null, reports);
        }
        if (this.point.same(afterTest) || this.point.same(afterUpdate)) {
            if (!scanner.kind().same(tokenRParen)) return failure(scanner, reports, "RParen", statementProduction(frame.kind), false);
            this.point = controlChild;
            return scanner.scan(reports);
        }
        if (this.point.same(afterThen)) {
            if (keyword(scanner, "else")) {
                this.point = alternativeChild;
                return scanner.scan(reports);
            }
        } else if (!this.point.same(closeControl)) throw new Error("Missing control continuation");
        const end = events.lastEnd();
        events.close(frame.kind, scanner.range(frame.start, end), frame.first);
        this.point = popRow(this.enclosing).resume;
        return true;
    }

    private child(this: mut<Body>, scanner: mut<Scanner>, events: mut<Completions>, frame: owned<Enclosing>, reports: mut<Reports>): boolean {
        const depth = frame.depth;
        let resume = blockChild;
        if (!frame.kind.same(formBlock)) {
            if (scanner.kind().same(tokenRBrace) || scanner.kind().same(tokenEnd) || keyword(scanner, "else")) {
                return failure(scanner, reports, "Statement", statementProduction(frame.kind), false);
            }
            if (keyword(scanner, "let") || keyword(scanner, "const") || usingDeclaration(scanner)) {
                return failure(scanner, reports, "LBrace", statementProduction(frame.kind), false);
            }
            resume = frame.kind.same(formIf) && this.point.same(controlChild) ? afterThen : closeControl;
        }
        if (scanner.kind().same(tokenLBrace)) {
            if (!reports.enter(chargeStatement, depth, scanner.span())) return false;
            return this.block(scanner, events, depth + 1, resume, reports);
        }
        if (keyword(scanner, "try")) {
            if (!reports.enter(chargeStatement, depth, scanner.span())) return false;
            if (this.protectedStatements === null) this.protectedStatements = createList<Protected>();
            appendRow(this.protectedStatements, new Protected(depth + 1, events.count(), scanner.start(), resume));
            return scanner.scan(reports) && this.protectedBlock(scanner, events, depth + 1, formTry, reports);
        }
        if (keyword(scanner, "if") || keyword(scanner, "while") || keyword(scanner, "for")) {
            const kind = keyword(scanner, "if") ? formIf : keyword(scanner, "while") ? formWhile : formFor;
            if (!reports.enter(chargeStatement, depth, scanner.span())) return false;
            appendRow(this.enclosing, new Enclosing(kind, depth + 1, events.count(), scanner.start(), resume));
            this.point = kind.same(formFor) ? forInitializer : readTest;
            if (!scanner.scan(reports)) return false;
            if (!scanner.kind().same(tokenLParen)) return failure(scanner, reports, "LParen", statementProduction(kind), false);
            return scanner.scan(reports);
        }
        return this.statement(scanner, events, depth, resume, null, reports);
    }
}

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): uint32 {
    let body = new Body();
    return body.read(scanner, events, null, reports) ? 0 : body.braces;
}

export function readConstant(scanner: mut<Scanner>, events: mut<Completions>, start: uint32, reports: mut<Reports>): uint32 | null {
    let body = new Body();
    return body.read(scanner, events, start, reports) ? null : body.braces;
}
