import { caseAbsent, caseOther, LoopExit, stepLiteral } from "../tokens/leaves.js";
import { catchParameterRole, loopItemRole } from "../tokens/declaration-roles.js";
import {
    localLet,
    localConst,
    evaluateStatement,
    evaluateThrow,
    evaluateYield,
    evaluateRelay,
    evaluateForUpdate,
    simpleAssignment,
    type AssignmentOperator,
} from "../tokens/operation-roles.js";
import { parameter as catchInput } from "../events/declaration-data.js";
import { Child, Siblings } from "../nodes/children.js";
import { localBinding, write } from "../events/statement-data.js";
import {
    Block,
    Branch,
    Clause,
    Evaluation,
    ForEach,
    ForLoop,
    Protected,
    Finalizer,
    Handler,
    Local,
    Return,
    Statement,
    Switch,
    DoLoop,
    Uninitialized,
    WhileLoop,
} from "../nodes/statement.js";
import { ModuleConstant } from "../nodes/declaration.js";
import { chargeExpression, chargeStatement, chargeType } from "../../diagnostics/dimensions.js";
import { type Production } from "../../platform/vocabulary.js";
import {
    tokenAssign,
    tokenColon,
    tokenEnd,
    tokenError,
    tokenLBrace,
    tokenLParen,
    tokenRBrace,
    tokenRParen,
    tokenSemicolon,
    tokenStar,
} from "../tokens/terminals.js";
import { issueLOOP04, issueSYN12 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { is, move, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { rowCount } from "../../platform/list.js";
import { assignment, stepping } from "../tokens/assignment.js";
import { Children, type Completions } from "../events/events.js";
import { Frames, readExpression } from "../expressions/expressions.js";
import { readParts, readPlaces } from "../expressions/destructuring.js";
import { assignsParts, beginsLabel, beginsParts, beginsVisit } from "../grammar/lookahead.js";
import { Label, Labels, noLabel, noLoop, secondLabel } from "../tokens/labels.js";
import { beginsCase, beginsTest, readTest } from "../grammar/switches.js";
import { startsExpression } from "../expressions/operands.js";
import { binding, failure, reserved, unsupported, keyword, word } from "../grammar/grammar.js";
import type { Scanner } from "../tokens/scan.js";
import type { Span } from "../../source/span.js";
import { readType } from "../grammar/types.js";

type Command = Statement | LoopExit | ModuleConstant;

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
    private labels: Labels;

    constructor(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>) {
        this.scanner = scanner;
        this.events = events;
        this.reports = reports;
        this.labels = new Labels();
    }

    private next(this: mut<Body>): boolean {
        return this.scanner.scan(this.reports);
    }

    // Whether an expression or an assignment begins here.
    private begins(): boolean {
        return stepping(this.scanner.kind()) !== null || startsExpression(this.scanner);
    }

    private start(): Start {
        return new Start(this.events.count(), this.scanner.start(), this.scanner.end());
    }

    private close(this: mut<Body>, form: owned<Command>, mark: Start): void {
        const end = mark.first === this.events.count() ? mark.keywordEnd : this.events.lastEnd();
        this.events.close(move(form), this.scanner.range(mark.start, end), mark.first);
    }

    private terminated(this: mut<Body>, form: owned<Command>, mark: Start, production: Production): boolean {
        if (this.scanner.kind().same(tokenSemicolon)) {
            this.events.close(move(form), this.scanner.range(mark.start, this.scanner.end()), mark.first);
            return this.next();
        }
        const boundary =
            this.scanner.lineBefore() ||
            this.scanner.kind().same(tokenEnd) ||
            (!is<ModuleConstant>(form) && this.scanner.kind().same(tokenRBrace));
        if (!boundary) {
            return failure(this.scanner, this.reports, "Semicolon", production);
        }
        this.close(move(form), mark);
        return true;
    }

    expression(this: mut<Body>, depth: uint32): boolean {
        let frames = new Frames(depth);
        while (readExpression(this.scanner, this.events, frames, readValue, this.reports)) {
            const count = rowCount(frames.rows);
            if (count === 0) {
                return true;
            }
            // A block arrow suspends its surrounding expression until the closing brace.
            const outside = this.labels.begin();
            if (!this.nestedBlock(depth + count)) {
                return false;
            }
            this.labels.end(outside);
        }
        return false;
    }

    // `[a, b] = value` or `({ a, b } = value)`. The parentheses belong to the assignment.
    private distribution(this: mut<Body>, depth: uint32, mark: Start): boolean {
        const group = this.scanner.kind().same(tokenLParen);
        if (!this.reports.admitNodes(chargeStatement, 3, this.scanner.span()) || (group && !this.next())) {
            return false;
        }
        if (!readPlaces(this.scanner, this.events, this.reports, depth, readValue)) {
            return false;
        }
        // assignsParts saw the assignment after these brackets before readPlaces read the destinations.
        if (!this.scanner.kind().same(tokenAssign)) {
            return failure(this.scanner, this.reports, "Assign", "ExpressionStatement");
        }
        if (!this.next() || !this.expression(depth)) {
            return false;
        }
        const data = write(new Children(this.events, mark.first), simpleAssignment);
        if (!group) {
            this.close(move(data), mark);
            return true;
        }
        if (!this.scanner.kind().same(tokenRParen)) {
            return failure(this.scanner, this.reports, "RParen", "ExpressionStatement");
        }
        this.events.close(move(data), this.scanner.range(mark.start, this.scanner.end()), mark.first);
        return this.next();
    }

    // `++n`
    private stepped(this: mut<Body>, depth: uint32, mark: Start, operator: AssignmentOperator): boolean {
        const site = this.scanner.span();
        if (!this.reports.admitNodes(chargeExpression, 2, site) || !this.next() || !this.expression(depth)) {
            return false;
        }
        const end = this.events.lastEnd();
        this.events.leaf(stepLiteral, site);
        const data = write(new Children(this.events, mark.first), operator);
        this.events.close(move(data), this.scanner.range(mark.start, end), mark.first);
        return true;
    }

    private update(this: mut<Body>, depth: uint32, mark: Start): boolean {
        if (assignsParts(this.scanner)) {
            return this.distribution(depth, mark);
        }
        const before = stepping(this.scanner.kind());
        if (before !== null) {
            return (
                this.reports.admitNodes(chargeStatement, 1, this.scanner.span()) && this.stepped(depth, mark, before)
            );
        }
        if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span()) || !this.expression(depth)) {
            return false;
        }
        const step = this.scanner.lineBefore() ? null : stepping(this.scanner.kind());
        const operator = step ?? assignment(this.scanner.kind());
        if (operator === null) {
            return true;
        }
        const site = this.scanner.span();
        if (!this.reports.admitNodes(chargeExpression, step === null ? 1 : 2, site) || !this.next()) {
            return false;
        }
        if (step !== null) {
            this.events.leaf(stepLiteral, site);
        } else if (!this.expression(depth)) {
            return false;
        }
        const data = write(new Children(this.events, mark.first), operator);
        this.close(move(data), mark);
        return true;
    }

    private local(this: mut<Body>, depth: uint32): Local | Uninitialized | null {
        const first = this.events.count();
        const constant = keyword(this.scanner, "const");
        const site = this.scanner.span();
        if (!this.reports.admitNodes(chargeStatement, 2, site) || !this.next()) {
            return null;
        }
        const parts = beginsParts(this.scanner.kind());
        if (parts) {
            if (!readParts(this.scanner, this.events, this.reports, depth, readValue)) {
                return null;
            }
        } else if (!binding(this.scanner, this.events, this.reports)) {
            return null;
        }
        const annotated = this.scanner.kind().same(tokenColon);
        if (annotated) {
            if (!this.reports.admitNodes(chargeType, 1, this.scanner.span()) || !this.next()) {
                return null;
            }
            if (!readType(this.scanner, this.events, this.reports, "Local", depth)) {
                return null;
            }
        }
        if (this.scanner.kind().same(tokenAssign)) {
            if (!this.next() || !this.expression(depth)) {
                return null;
            }
            return localBinding(new Children(this.events, first), constant ? localConst : localLet);
        }
        if (annotated && !constant && !parts) {
            const rows = new Children(this.events, first);
            return new Uninitialized(rows.at(0), rows.at(1));
        }
        failure(this.scanner, this.reports, "Assign", "Local");
        return null;
    }

    constant(this: mut<Body>, start: uint32, exported: boolean): boolean {
        const mark = new Start(this.events.count(), start, this.scanner.end());
        const local = this.local(0);
        if (!is<Local>(local)) {
            return false;
        }
        const value = new ModuleConstant(local.name, local.annotation, local.value, exported, false);
        return this.terminated(move(value), mark, "Local");
    }

    private returned(this: mut<Body>, depth: uint32): boolean {
        if (this.scanner.lineBefore()) {
            if (!startsExpression(this.scanner)) {
                return true;
            }
            this.reports.report(Finding.plain(issueSYN12, this.scanner.span(), null));
            return false;
        }
        const token = this.scanner.kind();
        if (token.same(tokenSemicolon) || token.same(tokenRBrace) || token.same(tokenEnd)) {
            return true;
        }
        return this.expression(depth);
    }

    private transfer(this: mut<Body>, depth: uint32, mark: Start): boolean {
        const returned = keyword(this.scanner, "return");
        const throwing = keyword(this.scanner, "throw");
        const yielding = keyword(this.scanner, "yield");
        const breaking = keyword(this.scanner, "break");
        if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span()) || !this.next()) {
            return false;
        }
        if (returned) {
            if (!this.returned(depth)) {
                return false;
            }
            const result = new Return(new Children(this.events, mark.first).optional(0));
            return this.terminated(move(result), mark, "Return");
        }
        if (throwing || yielding) {
            const production: Production = throwing ? "Throw" : "Yield";
            const relaying = yielding && !this.scanner.lineBefore() && this.scanner.kind().same(tokenStar);
            if (relaying && !this.next()) {
                return false;
            }
            if (this.scanner.lineBefore() || !startsExpression(this.scanner)) {
                return failure(this.scanner, this.reports, "Expression", production);
            }
            if (!this.expression(depth)) {
                return false;
            }
            const command = new Evaluation(
                throwing ? evaluateThrow : relaying ? evaluateRelay : evaluateYield,
                new Child(1),
            );
            return this.terminated(move(command), mark, production);
        }
        let loops: uint32 = 0;
        const named = !this.scanner.lineBefore() && word(this.scanner.kind()) && !reserved(this.scanner);
        const end = named ? this.scanner.end() : mark.keywordEnd;
        if (named) {
            const passed = this.labels.passed(this.scanner.spelling());
            const site = this.scanner.span();
            if (passed === null) {
                return this.mislabelled(site, null, noLabel);
            }
            loops = passed;
            if (!this.next()) {
                return false;
            }
        }
        const exit = new LoopExit(breaking, loops, named);
        return this.terminated(move(exit), new Start(mark.first, mark.start, end), breaking ? "Break" : "Continue");
    }

    private mislabelled(this: mut<Body>, site: Span, other: Span | null, reason: string): boolean {
        this.reports.report(Finding.hinted(issueLOOP04, site, other, reason));
        return false;
    }

    // `rows: for (…) …`
    private labelled(this: mut<Body>, depth: uint32): boolean {
        const label = new Label(this.scanner.spelling(), this.scanner.span());
        if (!this.next() || !this.next()) {
            return false;
        }
        if (this.scanner.kind().same(tokenError)) {
            return false;
        }
        if (!this.beginsLoop()) {
            return this.mislabelled(label.site, null, noLoop);
        }
        const other = this.labels.passed(label.name);
        const first = other === null ? null : this.labels.site(other);
        if (first !== null) {
            return this.mislabelled(label.site, first, secondLabel);
        }
        return this.loop(depth, label);
    }

    private beginsLoop(): boolean {
        return keyword(this.scanner, "while") || keyword(this.scanner, "do") || keyword(this.scanner, "for");
    }

    private loop(this: mut<Body>, depth: uint32, label: Label | null): boolean {
        this.labels.open(label);
        const name = label === null ? null : label.name;
        const read = keyword(this.scanner, "do") ? this.doLoop(depth, name) : this.control(depth, name);
        this.labels.close();
        return read;
    }

    private doLoop(this: mut<Body>, depth: uint32, label: string | null): boolean {
        const mark = this.start();
        if (
            !this.reports.enter(chargeStatement, depth, this.scanner.span()) ||
            !this.next() ||
            !this.child(depth + 1, "Do")
        ) {
            return false;
        }
        if (!keyword(this.scanner, "while")) {
            return failure(this.scanner, this.reports, "While", "Do");
        }
        if (!this.next() || !this.opened("Do") || !this.expression(depth + 1)) {
            return false;
        }
        if (!this.scanner.kind().same(tokenRParen)) {
            return failure(this.scanner, this.reports, "RParen", "Do");
        }
        const close = this.scanner.end();
        if (!this.next()) {
            return false;
        }
        const end = this.scanner.kind().same(tokenSemicolon) ? this.scanner.end() : close;
        const parts = new Children(this.events, mark.first);
        const command = new DoLoop(parts.at(0), parts.at(1), label);
        this.events.close(move(command), this.scanner.range(mark.start, end), mark.first);
        return end === close || this.next();
    }

    private simple(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (keyword(this.scanner, "let") || keyword(this.scanner, "const")) {
            const value = this.local(depth);
            return value !== null && this.terminated(move(value), mark, "Local");
        }
        if (
            keyword(this.scanner, "return") ||
            keyword(this.scanner, "throw") ||
            keyword(this.scanner, "yield") ||
            keyword(this.scanner, "break") ||
            keyword(this.scanner, "continue")
        ) {
            return this.transfer(depth, mark);
        }
        if (!this.begins()) {
            if (!this.scanner.kind().same(tokenEnd)) {
                return unsupported(this.scanner, this.reports, "Block");
            }
            return failure(this.scanner, this.reports, "RBrace", "Block");
        }
        if (!this.update(depth, mark)) {
            return false;
        }
        return this.terminated(new Evaluation(evaluateStatement, new Child(1)), mark, "ExpressionStatement");
    }

    block(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (!this.next()) {
            return false;
        }
        while (!this.scanner.kind().same(tokenRBrace)) {
            if (!this.statement(depth)) {
                return false;
            }
        }
        const data = new Block(new Children(this.events, mark.first).from(0));
        this.events.close(move(data), this.scanner.range(mark.start, this.scanner.end()), mark.first);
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
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span()) || !this.next()) {
            return false;
        }
        if (this.scanner.kind().same(tokenLParen)) {
            if (!this.next()) {
                return false;
            }
            const parameter = this.scanner.span();
            if (
                !this.reports.admitNodes(chargeStatement, 2, parameter) ||
                !binding(this.scanner, this.events, this.reports)
            ) {
                return false;
            }
            if (!this.scanner.kind().same(tokenRParen)) {
                return failure(this.scanner, this.reports, "RParen", "Catch");
            }
            const data = catchInput(new Children(this.events, mark.first), catchParameterRole);
            this.events.close(move(data), parameter, mark.first);
            if (!this.next()) {
                return false;
            }
        }
        if (!this.protectedBlock(depth + 1, "Catch")) {
            return false;
        }
        const parts = new Children(this.events, mark.first);
        const data = new Handler(parts.count === 2 ? parts.at(0) : null, parts.last());
        this.close(move(data), mark);
        return true;
    }

    private protection(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span()) || !this.next()) {
            return false;
        }
        if (!this.protectedBlock(depth + 1, "Try")) {
            return false;
        }
        const handler = keyword(this.scanner, "catch") ? this.events.nextChild(mark.first) : null;
        if (handler !== null && !this.handler(depth + 1)) {
            return false;
        }
        let last: Child | null = null;
        if (keyword(this.scanner, "finally")) {
            last = this.events.nextChild(mark.first);
            const finalizer = this.start();
            if (!this.reports.enter(chargeStatement, depth + 1, this.scanner.span()) || !this.next()) {
                return false;
            }
            if (!this.protectedBlock(depth + 2, "Finally")) {
                return false;
            }
            this.close(new Finalizer(new Child(1)), finalizer);
        } else if (handler === null) {
            return failure(this.scanner, this.reports, "CatchOrFinally", "Try");
        }
        const data = new Protected(new Child(1), handler, last);
        this.close(move(data), mark);
        return true;
    }

    private initializer(this: mut<Body>, depth: uint32): boolean {
        if (this.scanner.kind().same(tokenSemicolon)) {
            return this.next();
        }
        const mark = this.start();
        let form: Command = new Evaluation(evaluateStatement, new Child(1));
        if (keyword(this.scanner, "const") || keyword(this.scanner, "let")) {
            const local = this.local(depth);
            if (local === null) {
                return false;
            }
            form = local;
        } else {
            if (!this.begins()) {
                return failure(this.scanner, this.reports, "Expression", "For");
            }
            if (!this.update(depth, mark)) {
                return false;
            }
        }
        if (!this.scanner.kind().same(tokenSemicolon)) {
            return failure(this.scanner, this.reports, "Semicolon", "For");
        }
        return this.terminated(move(form), mark, "For");
    }

    private forEach(this: mut<Body>, mark: Start, depth: uint32, waits: boolean, label: string | null): boolean {
        const site = this.scanner.span();
        if (!keyword(this.scanner, "const")) {
            return failure(this.scanner, this.reports, "Const", "For");
        }
        if (!this.reports.admitNodes(chargeStatement, 2, site) || !this.next()) {
            return false;
        }
        const start = this.scanner.start();
        const first = this.events.count();
        if (beginsParts(this.scanner.kind())) {
            if (!readParts(this.scanner, this.events, this.reports, depth + 1, readValue)) {
                return false;
            }
        } else if (!binding(this.scanner, this.events, this.reports)) {
            return false;
        }
        const end = this.events.lastEnd();
        const item = catchInput(new Children(this.events, first), loopItemRole);
        this.events.close(move(item), this.scanner.range(start, end), first);
        if (!this.next() || !this.expression(depth + 1) || !this.controlBody(depth, "For")) {
            return false;
        }
        const parts = new Children(this.events, mark.first);
        const data = new ForEach(parts.at(0), parts.at(1), parts.at(2), waits, label);
        this.close(move(data), mark);
        return true;
    }

    private forLoop(this: mut<Body>, mark: Start, depth: uint32, label: string | null): boolean {
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span()) || !this.next()) {
            return false;
        }
        const waits = keyword(this.scanner, "await");
        if (waits && !this.next()) {
            return false;
        }
        if (!this.opened("For")) {
            return false;
        }
        if (beginsVisit(this.scanner)) {
            return this.forEach(mark, depth, waits, label);
        }
        if (waits) {
            return unsupported(this.scanner, this.reports, "For");
        }
        const initial = this.scanner.kind().same(tokenSemicolon) ? null : this.events.nextChild(mark.first);
        if (!this.initializer(depth + 1)) {
            return false;
        }
        const test = this.scanner.kind().same(tokenSemicolon) ? null : this.events.nextChild(mark.first);
        if (test !== null && !this.expression(depth + 1)) {
            return false;
        }
        if (!this.scanner.kind().same(tokenSemicolon)) {
            return failure(this.scanner, this.reports, "Semicolon", "For");
        }
        if (!this.next()) {
            return false;
        }
        let step: Child | null = null;
        if (!this.scanner.kind().same(tokenRParen)) {
            step = this.events.nextChild(mark.first);
            const update = this.start();
            if (!this.begins()) {
                return failure(this.scanner, this.reports, "Expression", "For");
            }
            if (!this.update(depth + 1, update)) {
                return false;
            }
            this.close(new Evaluation(evaluateForUpdate, new Child(1)), update);
        }
        const body = this.events.nextChild(mark.first);
        if (!this.controlBody(depth, "For")) {
            return false;
        }
        this.close(new ForLoop(initial, test, step, body, label), mark);
        return true;
    }

    // `case is<T>:`, `case null:`, `case 1:` or `default:`.
    private caseLabel(this: mut<Body>, depth: uint32): boolean {
        const other = keyword(this.scanner, "default");
        if (other) {
            if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span())) {
                return false;
            }
            this.events.leaf(caseOther, this.scanner.span());
        }
        if (!this.next() || (!other && !this.asked(depth))) {
            return false;
        }
        if (!this.scanner.kind().same(tokenColon)) {
            return failure(this.scanner, this.reports, "Colon", "Switch");
        }
        return this.next();
    }

    private asked(this: mut<Body>, depth: uint32): boolean {
        const absent = keyword(this.scanner, "null");
        if (!absent && !beginsTest(this.scanner)) {
            return this.expression(depth);
        }
        if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span())) {
            return false;
        }
        if (!absent) {
            return readTest(this.scanner, this.events, this.reports, depth);
        }
        this.events.leaf(caseAbsent, this.scanner.span());
        return this.next();
    }

    // The cases in a row and their body. Whether `default` is the last of them, or null after a finding.
    private clause(this: mut<Body>, depth: uint32): boolean | null {
        const mark = this.start();
        if (!this.reports.enter(chargeStatement, depth, this.scanner.span())) {
            return null;
        }
        let last = false;
        while (beginsCase(this.scanner) && !last) {
            last = keyword(this.scanner, "default");
            if (!this.caseLabel(depth + 1)) {
                return null;
            }
        }
        const body = this.start();
        if (this.scanner.kind().same(tokenRBrace) || beginsCase(this.scanner)) {
            failure(this.scanner, this.reports, "Statement", "Switch");
            return null;
        }
        if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span())) {
            return null;
        }
        if (this.scanner.kind().same(tokenSemicolon)) {
            if (!this.next()) {
                return null;
            }
        } else {
            while (!this.scanner.kind().same(tokenRBrace) && !beginsCase(this.scanner)) {
                if (!this.statement(depth + 1)) {
                    return null;
                }
            }
        }
        const block = new Block(new Children(this.events, body.first).from(0));
        this.close(move(block), body);
        const parts = new Children(this.events, mark.first);
        const data = new Clause(new Siblings(0, parts.count - 1), parts.last());
        this.close(move(data), mark);
        return last;
    }

    private choice(this: mut<Body>, depth: uint32): boolean {
        const mark = this.start();
        if (!this.openControl(depth, "Switch") || !this.expression(depth + 1)) {
            return false;
        }
        if (!this.scanner.kind().same(tokenRParen)) {
            return failure(this.scanner, this.reports, "RParen", "Switch");
        }
        if (!this.next()) {
            return false;
        }
        if (!this.scanner.kind().same(tokenLBrace)) {
            return failure(this.scanner, this.reports, "LBrace", "Switch");
        }
        if (!this.next()) {
            return false;
        }
        let last = false;
        while (!this.scanner.kind().same(tokenRBrace)) {
            if (last || !beginsCase(this.scanner)) {
                return failure(this.scanner, this.reports, last ? "RBrace" : "Case", "Switch");
            }
            const found = this.clause(depth + 1);
            if (found === null) {
                return false;
            }
            last = found;
        }
        const parts = new Children(this.events, mark.first);
        const data = new Switch(parts.at(0), parts.from(1));
        this.events.close(move(data), this.scanner.range(mark.start, this.scanner.end()), mark.first);
        return this.next();
    }

    private child(this: mut<Body>, depth: uint32, production: Production): boolean {
        const token = this.scanner.kind();
        if (token.same(tokenRBrace) || token.same(tokenEnd) || keyword(this.scanner, "else")) {
            return failure(this.scanner, this.reports, "Statement", production);
        }
        if (keyword(this.scanner, "let") || keyword(this.scanner, "const")) {
            return failure(this.scanner, this.reports, "LBrace", production);
        }
        return this.statement(depth);
    }

    private openControl(this: mut<Body>, depth: uint32, production: Production): boolean {
        return (
            this.reports.enter(chargeStatement, depth, this.scanner.span()) && this.next() && this.opened(production)
        );
    }

    private opened(this: mut<Body>, production: Production): boolean {
        if (!this.scanner.kind().same(tokenLParen)) {
            return failure(this.scanner, this.reports, "LParen", production);
        }
        return this.next();
    }

    private controlBody(this: mut<Body>, depth: uint32, production: Production): boolean {
        if (!this.scanner.kind().same(tokenRParen)) {
            return failure(this.scanner, this.reports, "RParen", production);
        }
        return this.next() && this.child(depth + 1, production);
    }

    private control(this: mut<Body>, depth: uint32, label: string | null): boolean {
        const mark = this.start();
        if (keyword(this.scanner, "for")) {
            return this.forLoop(mark, depth, label);
        }
        const branch = keyword(this.scanner, "if");
        const production: Production = branch ? "If" : "While";
        if (
            !this.openControl(depth, production) ||
            !this.expression(depth + 1) ||
            !this.controlBody(depth, production)
        ) {
            return false;
        }
        if (branch && keyword(this.scanner, "else")) {
            if (!this.next() || !this.child(depth + 1, production)) {
                return false;
            }
        }
        const parts = new Children(this.events, mark.first);
        const result: Statement = branch
            ? new Branch(parts.at(0), parts.at(1), parts.optional(2))
            : new WhileLoop(parts.at(0), parts.at(1), label);
        this.close(move(result), mark);
        return true;
    }

    private statement(this: mut<Body>, depth: uint32): boolean {
        if (this.scanner.kind().same(tokenLBrace)) {
            return this.nestedBlock(depth);
        }
        if (keyword(this.scanner, "if")) {
            return this.control(depth, null);
        }
        if (this.beginsLoop()) {
            return this.loop(depth, null);
        }
        if (keyword(this.scanner, "try")) {
            return this.protection(depth);
        }
        if (keyword(this.scanner, "switch")) {
            return this.choice(depth);
        }
        if (beginsLabel(this.scanner)) {
            return this.labelled(depth);
        }
        return this.simple(depth);
    }
}

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    let body = new Body(scanner, events, reports);
    return body.block(0);
}

export function readDirective(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    let frames = new Frames(0);
    frames.directive = true;
    if (!readExpression(scanner, events, frames, readValue, reports)) {
        return false;
    }
    return rowCount(frames.rows) === 0 || failure(scanner, reports, "Attribute", "Declaration");
}

export function readValue(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
): boolean {
    let body = new Body(scanner, events, reports);
    return body.expression(depth);
}

export function inputParts(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    return readParts(scanner, events, reports, 0, readValue);
}

export function readConstant(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    start: uint32,
    exported: boolean,
    reports: mut<Reports>,
): boolean {
    let body = new Body(scanner, events, reports);
    return body.constant(start, exported);
}
