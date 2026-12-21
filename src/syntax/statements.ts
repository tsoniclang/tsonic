import { assignment, type UpdateToken } from "../model/token.js";
import type { Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import type { Completions } from "./events.js";
import { type Operator, readExpression, startsExpression } from "./expressions.js";
import { binding, failure, keyword, word } from "./grammar.js";
import type { Scanner } from "./scan.js";
import { readType } from "./types.js";

type Part = "Statement" | "Initializer" | "Update" | "Module";
type Form = "Break" | "Continue" | "ForUpdate" | "Return" | "ExpressionStatement" | "Let" | "Const"
    | "UninitializedLet" | "ModuleConstant" | "Throw" | "Yield" | "Using";
type Container = "Block" | "If" | "For" | "While";
type Phase = "Initializer" | "Test" | "TestEnd" | "Update" | "Body" | "Alternative" | "Then" | "Else";

function declaration(scanner: mut<Scanner>, events: mut<Completions>, depth: uint32, constant: boolean,
    reports: mut<Reports>): "Const" | "Let" | "UninitializedLet" | null {
    const site = scanner.span();
    if (!reports.admitNodes("statement", 2, site) || !scanner.scan(reports)) return null;
    if (!binding(scanner, events, reports)) return null;
    const annotated = scanner.kind() === "Colon";
    if (annotated) {
        if (!reports.admitNodes("type", 1, scanner.span()) || !scanner.scan(reports)) return null;
        if (!readType(scanner, events, reports, "Local", depth)) return null;
    }
    if (scanner.kind() === "Assign") {
        if (!scanner.scan(reports)) return null;
        return constant ? "Const" : "Let";
    } else {
        if (constant || !annotated) {
            failure(scanner, reports, "Assign", "Local", false);
            return null;
        }
        return "UninitializedLet";
    }
}

class Enclosing {
    readonly kind: Container;
    readonly depth: uint32;
    readonly first: uint32;
    readonly start: uint32;
    phase: Phase;

    constructor(kind: Container, depth: uint32, first: uint32, start: uint32) {
        this.kind = kind;
        this.depth = depth;
        this.first = first;
        this.start = start;
        this.phase = kind === "For" ? "Initializer" : "Test";
    }
}

class Statement {
    readonly kind: "Statement";
    readonly part: Part;
    readonly depth: uint32;
    readonly first: uint32;
    readonly start: uint32;
    readonly keywordEnd: uint32;
    readonly form: Form;
    update: "Assign" | UpdateToken | null;

    constructor(part: Part, depth: uint32, first: uint32, start: uint32, keywordEnd: uint32, form: Form) {
        this.kind = "Statement";
        this.update = null;
        this.part = part;
        this.depth = depth;
        this.first = first;
        this.start = start;
        this.keywordEnd = keywordEnd;
        this.form = form;
    }
}

class Expression {
    readonly kind: "Expression";
    readonly depth: uint32;
    operators: List<Operator>;

    constructor(depth: uint32) {
        this.kind = "Expression";
        this.operators = createList<Operator>();
        this.depth = depth;
    }
}

class Protected {
    readonly kind: "Try";
    readonly depth: uint32;
    readonly first: uint32;
    readonly start: uint32;
    clause: "Catch" | "Finally" | null;
    clauseStart: uint32;
    clauseFirst: uint32;

    constructor(depth: uint32, first: uint32, start: uint32) {
        this.kind = "Try";
        this.clause = null;
        this.clauseStart = 0;
        this.clauseFirst = 0;
        this.depth = depth;
        this.first = first;
        this.start = start;
    }
}

type Frame = Statement | Enclosing | Expression | Protected;

function usingDeclaration(scanner: mut<Scanner>): boolean {
    if (!keyword(scanner, "using")) return false;
    const next = scanner.followingWord(false);
    return next !== null && word(next);
}

function statement(scanner: mut<Scanner>, events: mut<Completions>, pending: mut<List<Frame>>, depth: uint32,
    part: Part, start: uint32, reports: mut<Reports>): boolean {
    const site = scanner.span();
    const first = events.count();
    const constant = keyword(scanner, "const");
    let form: Form;
    let expression = false;
    if (part === "Statement" && usingDeclaration(scanner)) {
        if (!reports.admitNodes("statement", 2, site) || !scanner.scan(reports)
            || !binding(scanner, events, reports)) return false;
        if (scanner.kind() !== "Assign") return failure(scanner, reports, "Assign", "Using", false);
        if (!scanner.scan(reports)) return false;
        form = "Using";
        expression = true;
    } else if (part === "Statement" && (keyword(scanner, "throw") || keyword(scanner, "yield"))) {
        form = keyword(scanner, "throw") ? "Throw" : "Yield";
        if (!reports.admitNodes("statement", 1, site) || !scanner.scan(reports)) return false;
        if (scanner.lineBefore() || !startsExpression(scanner)) return failure(scanner, reports, "Expression", form, false);
        expression = true;
    } else if (part !== "Update" && (constant || keyword(scanner, "let"))) {
        const local = declaration(scanner, events, depth, constant, reports);
        if (local === null) return false;
        form = part === "Module" ? "ModuleConstant" : local;
        expression = local !== "UninitializedLet";
    } else if (part === "Statement" && (keyword(scanner, "break") || keyword(scanner, "continue"))) {
        form = keyword(scanner, "break") ? "Break" : "Continue";
        if (!reports.admitNodes("statement", 1, site) || !scanner.scan(reports)) return false;
    } else {
        const returned = part === "Statement" && keyword(scanner, "return");
        if (!returned && !startsExpression(scanner)) {
            if (part !== "Statement") return failure(scanner, reports, "Expression", "For", false);
            return failure(scanner, reports, "RBrace", "Block", scanner.kind() !== "End");
        }
        if (!reports.admitNodes("statement", 1, site)) return false;
        if (returned && !scanner.scan(reports)) return false;
        expression = !returned || (!scanner.lineBefore() && scanner.kind() !== "Semicolon"
            && scanner.kind() !== "RBrace" && scanner.kind() !== "End");
        form = returned ? "Return" : part === "Update" ? "ForUpdate" : "ExpressionStatement";
    }
    appendRow(pending, new Statement(part, depth, first, start, site.end(), form));
    if (expression) appendRow(pending, new Expression(depth));
    return true;
}

function finish(scanner: mut<Scanner>, events: mut<Completions>, pending: mut<List<Frame>>, current: mut<Statement>,
    reports: mut<Reports>): boolean {
    const token = scanner.kind();
    const form = current.form;
    if (current.update !== null) {
        events.close(current.update, scanner.range(current.start, events.at(events.count() - 1).span.end()), current.first);
    } else if (form === "ExpressionStatement" || form === "ForUpdate") {
        const update = assignment(token);
        if (update !== null) {
            if (!reports.admitNodes("expression", 1, scanner.span()) || !scanner.scan(reports)) return false;
            current.update = update;
            appendRow(pending, new Expression(current.depth));
            return true;
        }
    }
    const explicit = token === "Semicolon" && current.part !== "Update";
    if (current.part !== "Update" && !explicit) {
        if (current.part === "Initializer") return failure(scanner, reports, "Semicolon", "For", false);
        if (!scanner.lineBefore() && token !== "End" && (token !== "RBrace" || current.part === "Module")) {
            return failure(scanner, reports, "Semicolon", form === "Return" || form === "ExpressionStatement"
                || form === "Throw" || form === "Yield" || form === "Using" || form === "Break" || form === "Continue" ? form : "Local", false);
        }
    }
    const end = explicit ? scanner.end() : current.first === events.count() ? current.keywordEnd
        : events.at(events.count() - 1).span.end();
    events.close(form, scanner.range(current.start, end), current.first);
    popRow(pending);
    return !explicit || scanner.scan(reports);
}

function control(scanner: mut<Scanner>, events: mut<Completions>, pending: mut<List<Frame>>, frame: mut<Enclosing>,
    reports: mut<Reports>): boolean {
    if (frame.kind === "Block") throw new Error("Expected control statement");
    const depth = frame.depth;
    if (frame.phase === "Initializer") {
        frame.phase = "Test";
        if (scanner.kind() === "Semicolon") return scanner.scan(reports);
        return statement(scanner, events, pending, depth, "Initializer", scanner.start(), reports);
    }
    if (frame.phase === "Test") {
        frame.phase = "TestEnd";
        if (frame.kind !== "For" || scanner.kind() !== "Semicolon") appendRow(pending, new Expression(depth));
        return true;
    }
    if (frame.phase === "TestEnd" && frame.kind === "For") {
        if (scanner.kind() !== "Semicolon") return failure(scanner, reports, "Semicolon", "For", false);
        if (!scanner.scan(reports)) return false;
        frame.phase = "Update";
        if (scanner.kind() === "RParen") return true;
        return statement(scanner, events, pending, depth, "Update", scanner.start(), reports);
    }
    if (frame.phase === "TestEnd" || frame.phase === "Update") {
        if (scanner.kind() !== "RParen") return failure(scanner, reports, "RParen", frame.kind, false);
        frame.phase = "Body";
        return scanner.scan(reports);
    }
    if (frame.kind === "If" && frame.phase === "Then" && keyword(scanner, "else")) {
        frame.phase = "Alternative";
        return scanner.scan(reports);
    }
    events.close(frame.kind, scanner.range(frame.start, events.at(events.count() - 1).span.end()), frame.first);
    popRow(pending);
    return true;
}

class Body {
    private pending: List<Frame>;
    braces: uint32;

    constructor() {
        this.pending = createList<Frame>();
        this.braces = 0;
    }

    private block(this: mut<Body>, scanner: mut<Scanner>, events: Completions, depth: uint32, reports: mut<Reports>): boolean {
        appendRow(this.pending, new Enclosing("Block", depth, events.count(), scanner.start()));
        this.braces += 1;
        return scanner.scan(reports);
    }

    private protectedBlock(this: mut<Body>, scanner: mut<Scanner>, events: Completions, depth: uint32,
        form: "Try" | "Catch" | "Finally", reports: mut<Reports>): boolean {
        if (scanner.kind() !== "LBrace") return failure(scanner, reports, "LBrace", form, false);
        return reports.enter("statement", depth, scanner.span()) && this.block(scanner, events, depth + 1, reports);
    }

    private handler(this: mut<Body>, scanner: mut<Scanner>, events: mut<Completions>, frame: mut<Protected>,
        reports: mut<Reports>): boolean {
        const end = events.at(events.count() - 1).span.end();
        if (frame.clause !== null) events.close(frame.clause, scanner.range(frame.clauseStart, end), frame.clauseFirst);
        const clause = frame.clause === null && keyword(scanner, "catch") ? "Catch"
            : frame.clause !== "Finally" && keyword(scanner, "finally") ? "Finally" : null;
        if (clause === null) {
            if (frame.clause === null) return failure(scanner, reports, "CatchOrFinally", "Try", false);
            events.close("Try", scanner.range(frame.start, end), frame.first);
            popRow(this.pending);
            return true;
        }
        frame.clause = clause;
        frame.clauseStart = scanner.start();
        frame.clauseFirst = events.count();
        if (!reports.enter("statement", frame.depth, scanner.span()) || !scanner.scan(reports)) return false;
        if (clause === "Catch" && scanner.kind() === "LParen") {
            if (!scanner.scan(reports)) return false;
            const parameter = scanner.span();
            if (!reports.admitNodes("statement", 2, parameter) || !binding(scanner, events, reports)) return false;
            if (scanner.kind() !== "RParen") return failure(scanner, reports, "RParen", "Catch", false);
            events.close("CatchParameter", parameter, frame.clauseFirst);
            if (!scanner.scan(reports)) return false;
        }
        return this.protectedBlock(scanner, events, frame.depth + 1, clause, reports);
    }

    read(this: mut<Body>, scanner: mut<Scanner>, events: mut<Completions>, start: uint32 | null, reports: mut<Reports>): boolean {
        if (start === null) {
            if (!this.block(scanner, events, 0, reports)) return false;
        } else if (!statement(scanner, events, this.pending, 0, "Module", start, reports)) return false;
        while (rowCount(this.pending) !== 0) {
            let frame = editLast(this.pending);
            if (frame.kind === "Expression") {
                const result = readExpression(scanner, events, frame.depth, frame.operators, reports);
                if (!result) return false;
                if (result === "Done") popRow(this.pending);
                else {
                    const active = frame.depth + rowCount(frame.operators);
                    if (!reports.enter("statement", active, scanner.span())
                        || !this.block(scanner, events, active + 1, reports)) return false;
                }
            } else if (frame.kind === "Statement") {
                if (!finish(scanner, events, this.pending, frame, reports)) return false;
            } else if (frame.kind === "Try") {
                if (!this.handler(scanner, events, frame, reports)) return false;
            } else if (frame.kind !== "Block" && frame.phase !== "Body" && frame.phase !== "Alternative") {
                if (!control(scanner, events, this.pending, frame, reports)) return false;
            } else if (frame.kind === "Block" && scanner.kind() === "RBrace") {
                events.close("Block", scanner.range(frame.start, scanner.end()), frame.first);
                popRow(this.pending);
                this.braces -= 1;
                if (rowCount(this.pending) !== 0 && !scanner.scan(reports)) return false;
            } else if (!this.child(scanner, events, frame, reports)) return false;
        }
        return true;
    }

    private child(this: mut<Body>, scanner: mut<Scanner>, events: mut<Completions>, frame: mut<Enclosing>, reports: mut<Reports>): boolean {
        const depth = frame.depth;
        if (frame.kind !== "Block") {
            if (scanner.kind() === "RBrace" || scanner.kind() === "End" || keyword(scanner, "else")) {
                return failure(scanner, reports, "Statement", frame.kind, false);
            }
            if (keyword(scanner, "let") || keyword(scanner, "const") || usingDeclaration(scanner)) {
                return failure(scanner, reports, "LBrace", frame.kind, false);
            }
            frame.phase = frame.phase === "Alternative" ? "Else" : "Then";
        }
        if (scanner.kind() === "LBrace") {
            if (!reports.enter("statement", depth, scanner.span())) return false;
            return this.block(scanner, events, depth + 1, reports);
        }
        if (keyword(scanner, "try")) {
            if (!reports.enter("statement", depth, scanner.span())) return false;
            appendRow(this.pending, new Protected(depth + 1, events.count(), scanner.start()));
            return scanner.scan(reports) && this.protectedBlock(scanner, events, depth + 1, "Try", reports);
        }
        if (keyword(scanner, "if") || keyword(scanner, "while") || keyword(scanner, "for")) {
            const kind = keyword(scanner, "if") ? "If" : keyword(scanner, "while") ? "While" : "For";
            if (!reports.enter("statement", depth, scanner.span())) return false;
            appendRow(this.pending, new Enclosing(kind, depth + 1, events.count(), scanner.start()));
            if (!scanner.scan(reports)) return false;
            if (scanner.kind() !== "LParen") return failure(scanner, reports, "LParen", kind, false);
            return scanner.scan(reports);
        }
        return statement(scanner, events, this.pending, depth, "Statement", scanner.start(), reports);
    }
}

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): uint32 {
    const body = new Body();
    return body.read(scanner, events, null, reports) ? 0 : body.braces;
}

export function readConstant(scanner: mut<Scanner>, events: mut<Completions>, start: uint32, reports: mut<Reports>): uint32 | null {
    const body = new Body();
    return body.read(scanner, events, start, reports) ? null : body.braces;
}
