import { LoopExit, exitBreak, exitContinue } from "./leaves.js";
import { catchParameterRole, loopItemRole } from "./declaration-roles.js";
import { localLet, localConst, localUsing, evaluateStatement, evaluateThrow, evaluateYield, evaluateRelay,
    evaluateForUpdate } from "./operation-roles.js";
import { parameter as catchInput } from "./declaration-data.js";
import { Child } from "./children.js";
import { localBinding, write } from "./statement-data.js";
import { Block, Branch, Evaluation, ForEach, ForLoop, Protected, Finalizer, Handler, Local, Return, Statement,
    Uninitialized, WhileLoop } from "./statement.js";
import { ModuleConstant } from "./declaration.js";
import { chargeExpression, chargeStatement, chargeType } from "../diagnostics/dimensions.js";
import { type Production } from "../platform/vocabulary.js";
import { tokenAssign, tokenColon, tokenEnd, tokenLBrace, tokenLParen, tokenRBrace, tokenRParen,
    tokenSemicolon, tokenStar } from "./terminals.js";
import { issueSYN12 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { createList, rowCount } from "../platform/list.js";
import { assignment } from "./assignment.js";
import { Children, type Completions } from "./events.js";
import { type Pending, readExpression } from "./expressions.js";
import { startsExpression } from "./operands.js";
import { binding, failure, unsupported, keyword, word } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { readType } from "./types.js";

type Command = Statement | LoopExit | ModuleConstant;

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
    private scanner: mut<Scanner, scanner>;
    private events: mut<Completions, events>;
    private reports: mut<Reports, reports>;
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

    private close(this: mut<Body>, form: Command, mark: Start): void {
        const end = mark.first === this.events.count() ? mark.keywordEnd : this.events.lastEnd();
        this.events.close(form, this.scanner.range(mark.start, end), mark.first);
    }

    private terminated(this: mut<Body>, form: Command, mark: Start, production: Production): boolean {
        if (this.scanner.kind().same(tokenSemicolon)) {
            this.events.close(form, this.scanner.range(mark.start, this.scanner.end()), mark.first);
            return this.next();
        }
        const boundary = this.scanner.lineBefore() || this.scanner.kind().same(tokenEnd)
            || (!is<ModuleConstant>(form) && this.scanner.kind().same(tokenRBrace));
        if (!boundary) return failure(this.scanner, this.reports, "Semicolon", production);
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
        const data = write(new Children(this.events, mark.first), operator);
        this.close(data, mark);
        return true;
    }

    private local(this: mut<Body>, depth: uint32): Local | Uninitialized | null {
        const first = this.events.count();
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
            return localBinding(new Children(this.events, first), constant ? localConst : localLet);
        }
        if (annotated && !constant) {
            const parts = new Children(this.events, first);
            return new Uninitialized(parts.at(0), parts.at(1));
        }
        failure(this.scanner, this.reports, "Assign", "Local");
        return null;
    }

    constant(this: mut<Body>, start: uint32, exported: boolean): boolean {
        const mark = new Start(this.events.count(), start, this.scanner.end());
        const local = this.local(0);
        if (!is<Local>(local)) return false;
        const value = new ModuleConstant(local.name, local.annotation, local.value, exported);
        return this.terminated(value, mark, "Local");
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

    private transfer(this: mut<Body>, depth: uint32, mark: Start): boolean {
        const returned = keyword(this.scanner, "return");
        const throwing = keyword(this.scanner, "throw");
        const yielding = keyword(this.scanner, "yield");
        const breaking = keyword(this.scanner, "break");
        if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span()) || !this.next()) return false;
        if (returned) {
            if (!this.returned(depth)) return false;
            const result = new Return(new Children(this.events, mark.first).optional(0));
            return this.terminated(result, mark, "Return");
        }
        if (throwing || yielding) {
            const production: Production = throwing ? "Throw" : "Yield";
            const relaying = yielding && !this.scanner.lineBefore() && this.scanner.kind().same(tokenStar);
            if (relaying && !this.next()) return false;
            if (this.scanner.lineBefore() || !startsExpression(this.scanner)) {
                return failure(this.scanner, this.reports, "Expression", production);
            }
            if (!this.expression(depth)) return false;
            const command = new Evaluation(throwing ? evaluateThrow : relaying ? evaluateRelay : evaluateYield, new Child(1));
            return this.terminated(command, mark, production);
        }
        if (breaking) return this.terminated(exitBreak, mark, "Break");
        return this.terminated(exitContinue, mark, "Continue");
    }

    private simple(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (usingDeclaration(this.scanner)) {
            if (!this.usingBinding(depth)) return false;
            const value = localBinding(new Children(this.events, mark.first), localUsing);
            return this.terminated(value, mark, "Using");
        }
        if (keyword(this.scanner, "let") || keyword(this.scanner, "const")) {
            const value = this.local(depth);
            return value !== null && this.terminated(value, mark, "Local");
        }
        if (keyword(this.scanner, "return") || keyword(this.scanner, "throw") || keyword(this.scanner, "yield")
            || keyword(this.scanner, "break") || keyword(this.scanner, "continue")) return this.transfer(depth, mark);
        if (!startsExpression(this.scanner)) {
            if (!this.scanner.kind().same(tokenEnd)) return unsupported(this.scanner, this.reports, "Block");
            return failure(this.scanner, this.reports, "RBrace", "Block");
        }
        if (!this.update(depth, mark)) return false;
        return this.terminated(new Evaluation(evaluateStatement, new Child(1)), mark, "ExpressionStatement");
    }

    block(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        this.braces += 1;
        if (!this.next()) return false;
        while (!this.scanner.kind().same(tokenRBrace)) {
            if (!this.statement(depth)) return false;
        }
        const data = new Block(new Children(this.events, mark.first).from(0));
        this.events.close(data, this.scanner.range(mark.start, this.scanner.end()), mark.first);
        this.braces -= 1;
        return true;
    }

    private nestedBlock(this: mut<Body>, depth: uint32): boolean {
        return this.reports.enter(chargeStatement, depth, this.scanner.span()) && this.block(depth + 1) && this.next();
    }

    private protectedBlock(this: mut<Body>, depth: uint32, production: Production): boolean {
        if (!this.scanner.kind().same(tokenLBrace)) {
            return failure(this.scanner, this.reports, "LBrace", production);
        }
        return this.nestedBlock(depth);
    }

    private handler(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span()) || !this.next()) return false;
        if (this.scanner.kind().same(tokenLParen)) {
            if (!this.next()) return false;
            const parameter = this.scanner.span();
            if (!this.reports.admitNodes(chargeStatement, 2, parameter)
                || !binding(this.scanner, this.events, this.reports)) return false;
            if (!this.scanner.kind().same(tokenRParen)) return failure(this.scanner, this.reports, "RParen", "Catch");
            const data = catchInput(new Children(this.events, mark.first), catchParameterRole);
            this.events.close(data, parameter, mark.first);
            if (!this.next()) return false;
        }
        if (!this.protectedBlock(depth + 1, "Catch")) return false;
        const parts = new Children(this.events, mark.first);
        const data = new Handler(parts.count === 2 ? parts.at(0) : null, parts.last());
        this.close(data, mark);
        return true;
    }

    private protection(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span()) || !this.next()) return false;
        if (!this.protectedBlock(depth + 1, "Try")) return false;
        const handler = keyword(this.scanner, "catch") ? this.events.nextChild(mark.first) : null;
        if (handler !== null && !this.handler(depth + 1)) return false;
        let last: Child | null = null;
        if (keyword(this.scanner, "finally")) {
            last = this.events.nextChild(mark.first);
            const finalizer = this.start();
            if (!this.reports.enter(chargeStatement, depth + 1, this.scanner.span()) || !this.next()) return false;
            if (!this.protectedBlock(depth + 2, "Finally")) return false;
            this.close(new Finalizer(new Child(1)), finalizer);
        } else if (handler === null) return failure(this.scanner, this.reports, "CatchOrFinally", "Try");
        const data = new Protected(new Child(1), handler, last);
        this.close(data, mark);
        return true;
    }

    private initializer(this: mut<Body>, depth: uint32): boolean {
        if (this.scanner.kind().same(tokenSemicolon)) return this.next();
        const mark = this.start();
        let form: Command = new Evaluation(evaluateStatement, new Child(1));
        if (keyword(this.scanner, "const") || keyword(this.scanner, "let")) {
            const local = this.local(depth);
            if (local === null) return false;
            form = local;
        } else {
            if (!startsExpression(this.scanner)) return failure(this.scanner, this.reports, "Expression", "For");
            if (!this.update(depth, mark)) return false;
        }
        if (!this.scanner.kind().same(tokenSemicolon)) return failure(this.scanner, this.reports, "Semicolon", "For");
        return this.terminated(form, mark, "For");
    }

    // Whether `const name of` starts here.
    private visits(this: mut<Body>): boolean {
        if (!keyword(this.scanner, "const") && !keyword(this.scanner, "let")) return false;
        const saved = this.scanner.bookmark();
        const named = this.scanner.preview() && word(this.scanner.kind()) && this.scanner.preview();
        const found = named && keyword(this.scanner, "of");
        this.scanner.restore(saved);
        return found;
    }

    private forEach(this: mut<Body>, mark: Start, depth: uint32, waits: boolean): boolean {
        const site = this.scanner.span();
        if (!keyword(this.scanner, "const")) return failure(this.scanner, this.reports, "Const", "For");
        if (!this.reports.admitNodes(chargeStatement, 2, site) || !this.next()) return false;
        const name = this.scanner.span();
        const first = this.events.count();
        if (!binding(this.scanner, this.events, this.reports)) return false;
        const item = catchInput(new Children(this.events, first), loopItemRole);
        this.events.close(item, name, first);
        if (!this.next() || !this.expression(depth + 1) || !this.controlBody(depth, "For")) return false;
        const parts = new Children(this.events, mark.first);
        const data = new ForEach(parts.at(0), parts.at(1), parts.at(2), waits);
        this.close(data, mark);
        return true;
    }

    private forLoop(this: mut<Body>, mark: Start, depth: uint32): boolean {
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span()) || !this.next()) return false;
        const waits = keyword(this.scanner, "await");
        if (waits && !this.next()) return false;
        if (!this.opened("For")) return false;
        if (this.visits()) return this.forEach(mark, depth, waits);
        if (waits) return unsupported(this.scanner, this.reports, "For");
        const initial = this.scanner.kind().same(tokenSemicolon) ? null : this.events.nextChild(mark.first);
        if (!this.initializer(depth + 1)) return false;
        const test = this.scanner.kind().same(tokenSemicolon) ? null : this.events.nextChild(mark.first);
        if (test !== null && !this.expression(depth + 1)) return false;
        if (!this.scanner.kind().same(tokenSemicolon)) return failure(this.scanner, this.reports, "Semicolon", "For");
        if (!this.next()) return false;
        let step: Child | null = null;
        if (!this.scanner.kind().same(tokenRParen)) {
            step = this.events.nextChild(mark.first);
            const update = this.start();
            if (!startsExpression(this.scanner)) return failure(this.scanner, this.reports, "Expression", "For");
            if (!this.update(depth + 1, update)) return false;
            this.close(new Evaluation(evaluateForUpdate, new Child(1)), update);
        }
        const body = this.events.nextChild(mark.first);
        if (!this.controlBody(depth, "For")) return false;
        this.close(new ForLoop(initial, test, step, body), mark);
        return true;
    }

    private child(this: mut<Body>, depth: uint32, production: Production): boolean {
        const token = this.scanner.kind();
        if (token.same(tokenRBrace) || token.same(tokenEnd) || keyword(this.scanner, "else")) {
            return failure(this.scanner, this.reports, "Statement", production);
        }
        if (keyword(this.scanner, "let") || keyword(this.scanner, "const") || usingDeclaration(this.scanner)) {
            return failure(this.scanner, this.reports, "LBrace", production);
        }
        return this.statement(depth);
    }

    private openControl(this: mut<Body>, depth: uint32, production: Production): boolean {
        return this.reports.enter(chargeStatement, depth, this.scanner.span()) && this.next() && this.opened(production);
    }

    private opened(this: mut<Body>, production: Production): boolean {
        if (!this.scanner.kind().same(tokenLParen)) return failure(this.scanner, this.reports, "LParen", production);
        return this.next();
    }

    private controlBody(this: mut<Body>, depth: uint32, production: Production): boolean {
        if (!this.scanner.kind().same(tokenRParen)) return failure(this.scanner, this.reports, "RParen", production);
        return this.next() && this.child(depth + 1, production);
    }

    private control(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (keyword(this.scanner, "for")) return this.forLoop(mark, depth);
        const branch = keyword(this.scanner, "if");
        const production: Production = branch ? "If" : "While";
        if (!this.openControl(depth, production) || !this.expression(depth + 1) || !this.controlBody(depth, production)) return false;
        if (branch && keyword(this.scanner, "else")) {
            if (!this.next() || !this.child(depth + 1, production)) return false;
        }
        const parts = new Children(this.events, mark.first);
        const result: Statement = branch ? new Branch(parts.at(0), parts.at(1), parts.optional(2))
            : new WhileLoop(parts.at(0), parts.at(1));
        this.close(result, mark);
        return true;
    }

    private statement(this: mut<Body>, depth: uint32): boolean {
        if (this.scanner.kind().same(tokenLBrace)) return this.nestedBlock(depth);
        if (keyword(this.scanner, "if") || keyword(this.scanner, "while") || keyword(this.scanner, "for")) {
            return this.control(depth);
        }
        if (keyword(this.scanner, "try")) return this.protection(depth);
        return this.simple(depth);
    }
}

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): uint32 {
    let body = new Body(scanner, events, reports);
    return body.block(0) ? 0 : body.braces;
}

export function readConstant(scanner: mut<Scanner>, events: mut<Completions>, start: uint32, exported: boolean,
    reports: mut<Reports>): uint32 | null {
    let body = new Body(scanner, events, reports);
    return body.constant(start, exported) ? null : body.braces;
}
