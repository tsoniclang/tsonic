import { Child } from "../nodes/children.js";
import { type Field, type ModuleConstant, OperatorKey, Routine, RoutineModifiers } from "../nodes/declaration.js";
import {
    operatorBaseName,
    receiverNameRole,
    decoratorNameRole,
    modifierStatic,
    modifierPrivate,
    modifierPublic,
    modifierReadonly,
    type Modifier,
} from "../tokens/leaves.js";
import {
    RoutineRole,
    routineFunction,
    routineMethod,
    routineStaticMethod,
    routineRequirement,
    ordinaryParameter,
    receiverParameterRole,
    restParameter,
} from "../tokens/declaration-roles.js";
import {
    Prefix,
    plain,
    parameters,
    parameter,
    operatorKey,
    field,
    constantMember,
    constructorMember,
    decorator,
} from "../events/declaration-data.js";
import { FunctionModifier } from "../tokens/modifier.js";
import { issueBIND01, issueSYN04 } from "../../diagnostics/codes.js";
import {
    chargeClass,
    chargeDecorator,
    chargeInterface,
    chargeParameter,
    chargeType,
} from "../../diagnostics/dimensions.js";
import {
    tokenAssign,
    tokenAt,
    tokenColon,
    tokenComma,
    tokenDot,
    tokenEnd,
    tokenLBrace,
    tokenLBracket,
    tokenLParen,
    tokenLess,
    tokenOther,
    tokenRBrace,
    tokenRBracket,
    tokenRParen,
    tokenSemicolon,
    tokenSpread,
    tokenStar,
    type Terminal,
} from "../tokens/terminals.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { is, move, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Children, type Completions } from "../events/events.js";
import { binding, failure, unsupported, keyword, memberBinding, reserved, word } from "../grammar/grammar.js";
import { readResult, readType, typeParameters } from "../grammar/types.js";
import type { Production } from "../../platform/vocabulary.js";
import { beginsParts } from "../grammar/lookahead.js";
import type { Scanner } from "../tokens/scan.js";
import { passBlock } from "../grammar/skim.js";
import { inputParts, readBlock, readValue } from "./statements.js";

// Whether a member goes on with this after a modifier.
function goesOn(terminal: Terminal): boolean {
    return word(terminal) || terminal.same(tokenLBracket) || terminal.same(tokenStar);
}

// After public, private or async is chosen, the following token is already known to scan.
// The caller still returns on a stopped scanner, as at every advance.
function sameLineMember(scanner: mut<Scanner>): boolean {
    const next = scanner.followingWord();
    return next !== null && !next.lineBefore && goesOn(next.terminal);
}

function staticMember(scanner: mut<Scanner>): boolean {
    const next = scanner.followingWord();
    return next !== null && goesOn(next.terminal);
}

function asyncMember(scanner: mut<Scanner>): boolean {
    return keyword(scanner, "async") && sameLineMember(scanner);
}

export class Opening implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly first: uint32;
    readonly prefix: Prefix;
    readonly exported: boolean;
    readonly suspension: FunctionModifier | null;

    constructor(start: uint32, first: uint32, prefix: Prefix, exported: boolean, suspension: FunctionModifier | null) {
        this.prefix = prefix;
        this.exported = exported;
        this.suspension = suspension;
        this.start = start;
        this.first = first;
    }
}

// Which inputs a head can have beside those with a name: parts of a value, and one for the remaining arguments.
class InputForms implements ImplicitlyCopyable {
    readonly parts: boolean;
    readonly rest: boolean;

    constructor(parts: boolean, rest: boolean) {
        this.parts = parts;
        this.rest = rest;
    }
}

export class Members {
    private scanner: mut<Scanner>;
    // What is read here has no body.
    private readonly external: boolean;
    // Only headers count. A body is passed over.
    private readonly headers: boolean;

    constructor(scanner: mut<Scanner>, external: boolean, headers: boolean) {
        this.scanner = scanner;
        this.external = external;
        this.headers = headers;
    }

    private parameters(
        this: mut<Members>,
        events: mut<Completions>,
        receiver: Child | null,
        takes: InputForms,
        reports: mut<Reports>,
    ): boolean {
        let firstSlot = true;
        while (!this.scanner.kind().same(tokenRParen)) {
            const start = this.scanner.start();
            const rest = takes.rest && this.scanner.kind().same(tokenSpread);
            if (rest && !this.scanner.scan(reports)) {
                return false;
            }
            const parts = beginsParts(this.scanner.kind());
            // Without a body nothing takes the parts.
            if (parts && (rest || !takes.parts)) {
                return failure(this.scanner, reports, "BindingName", "Parameters");
            }
            if (!parts && !word(this.scanner.kind())) {
                return failure(this.scanner, reports, "RParen", "Parameters");
            }
            const first = events.count();
            const name = this.scanner.span();
            if (!reports.admitNodes(chargeParameter, 3, name)) {
                return false;
            }
            const self = firstSlot && receiver !== null;
            if (!firstSlot && keyword(this.scanner, "this")) {
                return failure(this.scanner, reports, "BindingName", "Parameters");
            }
            if (self) {
                events.text(receiverNameRole, name, null);
                if (!this.scanner.scan(reports)) {
                    return false;
                }
            } else if (parts) {
                if (!inputParts(this.scanner, events, reports)) {
                    return false;
                }
            } else if (!binding(this.scanner, events, reports)) {
                return false;
            }
            if (!this.scanner.kind().same(tokenColon)) {
                return failure(this.scanner, reports, "Colon", "Parameters");
            }
            if (!this.scanner.scan(reports) || !readType(this.scanner, events, reports, "Parameters", 0)) {
                return false;
            }
            const end = events.lastEnd();
            const role = self ? receiverParameterRole : rest ? restParameter : ordinaryParameter;
            const data = parameter(new Children(events, first), role);
            events.close(move(data), this.scanner.range(start, end), first);
            firstSlot = false;
            if (rest || !this.scanner.kind().same(tokenComma)) {
                break;
            }
            if (!this.scanner.scan(reports)) {
                return false;
            }
        }
        if (!this.scanner.kind().same(tokenRParen)) {
            return failure(this.scanner, reports, "RParen", "Parameters");
        }
        return this.scanner.scan(reports);
    }

    private body(this: mut<Members>, events: mut<Completions>, reports: mut<Reports>): boolean {
        return this.headers ? passBlock(this.scanner, events, reports) : readBlock(this.scanner, events, reports);
    }

    // Something without a body ends with a semicolon, a new line, or what contains it.
    private ended(this: mut<Members>, single: boolean, reports: mut<Reports>): boolean {
        const kind = this.scanner.kind();
        if (kind.same(tokenSemicolon) || kind.same(single ? tokenEnd : tokenRBrace) || this.scanner.lineBefore()) {
            return true;
        }
        return failure(this.scanner, reports, "Semicolon", single ? "Declaration" : "Class");
    }

    // The scanner stands at the last token of a body, or behind a declaration without one.
    private next(this: mut<Members>, reports: mut<Reports>): boolean {
        return (this.external && !this.scanner.kind().same(tokenSemicolon)) || this.scanner.scan(reports);
    }

    callable(
        this: mut<Members>,
        form: RoutineRole,
        mark: Opening,
        name: Span,
        events: mut<Completions>,
        reports: mut<Reports>,
    ): boolean {
        const operator = is<OperatorKey>(events.at(events.count() - 1).data);
        const head = new Children(events, mark.first).at(mark.prefix.slot);
        const types = this.scanner.kind().same(tokenLess) ? events.nextChild(mark.first) : null;
        if (types !== null && !typeParameters(this.scanner, events, false, reports)) {
            return false;
        }
        if (!this.scanner.kind().same(tokenLParen)) {
            if (this.scanner.kind().same(tokenOther)) {
                return failure(
                    this.scanner,
                    reports,
                    "LParen",
                    this.scanner.start() === name.end() ? "BindingName" : "Parameters",
                );
            }
            const constant =
                form.same(routineStaticMethod) &&
                !this.external &&
                !operator &&
                types === null &&
                mark.suspension === null;
            return failure(
                this.scanner,
                reports,
                "LParen",
                form.same(routineRequirement) ? "Interface" : constant ? "Class" : "Parameters",
            );
        }
        if (!this.scanner.scan(reports)) {
            return false;
        }
        const method = form.same(routineMethod) || form.same(routineRequirement) || form.same(routineStaticMethod);
        const receiver =
            (method || form.same(routineFunction)) && keyword(this.scanner, "this")
                ? events.nextChild(mark.first)
                : null;
        const takes = new InputForms(!this.external && !form.same(routineRequirement), !operator);
        if (!this.parameters(events, receiver, takes, reports)) {
            return false;
        }
        const inputs = parameters(new Children(events, mark.first), mark.prefix, types, method ? receiver : null);
        // Without a colon the body decides.
        const result = this.scanner.kind().same(tokenColon) ? events.nextChild(mark.first) : null;
        const modifiers = new RoutineModifiers(
            form,
            mark.prefix.decorator,
            mark.prefix.restricted,
            mark.suspension,
            mark.exported,
        );
        if (result !== null) {
            const required = form.same(routineRequirement);
            const member = required || form.same(routineMethod) || form.same(routineStaticMethod);
            const charge = required ? chargeInterface : chargeClass;
            if (member && !reports.admitNodes(charge, 1, this.scanner.span())) {
                return false;
            }
            if (!this.scanner.scan(reports) || !readResult(this.scanner, events, reports, 0)) {
                return false;
            }
        }
        if (this.external) {
            if (!this.ended(form.same(routineFunction), reports)) {
                return false;
            }
            const end = this.scanner.kind().same(tokenSemicolon) ? this.scanner.end() : events.lastEnd();
            const data = new Routine(head, inputs, result, null, modifiers);
            events.close(move(data), this.scanner.range(mark.start, end), mark.first);
            return true;
        }
        if (form.same(routineRequirement)) {
            const terminated = this.scanner.kind().same(tokenSemicolon);
            if (!terminated && !this.scanner.kind().same(tokenRBrace) && !this.scanner.lineBefore()) {
                return failure(this.scanner, reports, "Semicolon", "Interface");
            }
            const end = terminated ? this.scanner.end() : events.lastEnd();
            const data = new Routine(head, inputs, result, null, modifiers);
            events.close(move(data), this.scanner.range(mark.start, end), mark.first);
            return !terminated || this.scanner.scan(reports);
        }
        if (this.scanner.kind().same(tokenSemicolon) || this.scanner.kind().same(tokenEnd)) {
            reports.report(Finding.expected(issueSYN04, this.scanner.span(), name, "LBrace"));
            return false;
        }
        if (!this.scanner.kind().same(tokenLBrace)) {
            return failure(this.scanner, reports, "LBrace", "Block");
        }
        if (!this.body(events, reports)) {
            return false;
        }
        const data = new Routine(head, inputs, result, new Children(events, mark.first).last(), modifiers);
        events.close(move(data), this.scanner.range(mark.start, this.scanner.end()), mark.first);
        return true;
    }

    decorator(this: mut<Members>, events: mut<Completions>, reports: mut<Reports>): Span | null {
        const first = events.count();
        const start = this.scanner.start();
        if (!this.scanner.scan(reports)) {
            return null;
        }
        if (!word(this.scanner.kind()) || reserved(this.scanner)) {
            failure(this.scanner, reports, "BindingName", "Decorator");
            return null;
        }
        const name = this.scanner.span();
        if (!reports.admitNodes(chargeDecorator, 2, name)) {
            return null;
        }
        events.text(decoratorNameRole, name, this.scanner.decodedName());
        const data = decorator(new Children(events, first));
        events.close(move(data), this.scanner.range(start, name.end()), first);
        return this.scanner.scan(reports) ? name : null;
    }

    private operator(
        this: mut<Members>,
        mark: Opening,
        form: RoutineRole,
        events: mut<Completions>,
        reports: mut<Reports>,
    ): boolean {
        const open = this.scanner.start();
        const key = events.count();
        if (!reports.admitNodes(chargeClass, 5, this.scanner.span()) || !this.scanner.scan(reports)) {
            return false;
        }
        if (!word(this.scanner.kind()) || reserved(this.scanner)) {
            return failure(this.scanner, reports, "BindingName", "Class");
        }
        events.text(operatorBaseName, this.scanner.span(), this.scanner.decodedName());
        if (!this.scanner.scan(reports)) {
            return false;
        }
        if (!this.scanner.kind().same(tokenDot)) {
            return failure(this.scanner, reports, "Dot", "Class");
        }
        if (!this.scanner.scan(reports)) {
            return false;
        }
        const selector = this.scanner.span();
        if (!memberBinding(this.scanner, events, reports)) {
            return false;
        }
        if (!this.scanner.kind().same(tokenRBracket)) {
            return failure(this.scanner, reports, "RBracket", "Class");
        }
        const data = operatorKey(new Children(events, key));
        events.close(move(data), this.scanner.range(open, this.scanner.end()), key);
        if (!this.scanner.scan(reports) || !this.callable(form, mark, selector, events, reports)) {
            return false;
        }
        return form.same(routineRequirement) || this.next(reports);
    }

    private field(this: mut<Members>, mark: Opening, events: mut<Completions>, reports: mut<Reports>): boolean {
        if (!this.scanner.kind().same(tokenColon)) {
            return failure(this.scanner, reports, "Colon", "Class");
        }
        if (!this.scanner.scan(reports) || !readType(this.scanner, events, reports, "Class", 0)) {
            return false;
        }
        const data = field(new Children(events, mark.first), mark.prefix);
        return this.stored(move(data), mark, events, reports);
    }

    // `static readonly name = value`
    private constant(this: mut<Members>, mark: Opening, events: mut<Completions>, reports: mut<Reports>): boolean {
        if (this.scanner.kind().same(tokenColon)) {
            if (!reports.admitNodes(chargeType, 1, this.scanner.span()) || !this.scanner.scan(reports)) {
                return false;
            }
            if (!readType(this.scanner, events, reports, "Class", 0)) {
                return false;
            }
        }
        if (!this.scanner.kind().same(tokenAssign)) {
            return failure(this.scanner, reports, "Assign", "Class");
        }
        if (!this.scanner.scan(reports) || !readValue(this.scanner, events, reports, 0)) {
            return false;
        }
        const data = constantMember(new Children(events, mark.first), mark.prefix);
        return this.stored(move(data), mark, events, reports);
    }

    private stored(
        this: mut<Members>,
        data: owned<Field | ModuleConstant>,
        mark: Opening,
        events: mut<Completions>,
        reports: mut<Reports>,
    ): boolean {
        const terminated = this.scanner.kind().same(tokenSemicolon);
        if (!terminated && !this.scanner.kind().same(tokenRBrace) && !this.scanner.lineBefore()) {
            return failure(this.scanner, reports, "Semicolon", "Class");
        }
        const end = terminated ? this.scanner.end() : events.lastEnd();
        events.close(move(data), this.scanner.range(mark.start, end), mark.first);
        return !terminated || this.scanner.scan(reports);
    }

    private construction(this: mut<Members>, mark: Opening, events: mut<Completions>, reports: mut<Reports>): boolean {
        if (this.external) {
            if (!this.ended(false, reports)) {
                return false;
            }
        } else {
            if (!this.scanner.kind().same(tokenLBrace)) {
                return failure(this.scanner, reports, "LBrace", "Class");
            }
            if (!this.body(events, reports)) {
                return false;
            }
        }
        const last = this.scanner.kind().same(this.external ? tokenSemicolon : tokenRBrace);
        const data = constructorMember(new Children(events, mark.first), mark.prefix, this.external);
        const end = last ? this.scanner.end() : events.lastEnd();
        events.close(move(data), this.scanner.range(mark.start, end), mark.first);
        return this.next(reports);
    }

    // Null if one of the marks cannot stand here.
    private suspension(this: mut<Members>, fixed: Production | null, reports: mut<Reports>): FunctionModifier | null {
        const other = fixed ?? (this.external ? "Class" : null);
        if (other !== null) {
            unsupported(this.scanner, reports, other);
            return null;
        }
        const waits = asyncMember(this.scanner);
        const mark = waits ? this.scanner.span() : null;
        if (waits && !this.scanner.scan(reports)) {
            return null;
        }
        const star = this.scanner.kind().same(tokenStar) ? this.scanner.span() : null;
        if (star !== null && !this.scanner.scan(reports)) {
            return null;
        }
        if (
            this.scanner.kind().same(tokenLBracket) ||
            (word(this.scanner.kind()) && this.scanner.wordIs("constructor"))
        ) {
            unsupported(this.scanner, reports, "Class");
            return null;
        }
        return new FunctionModifier(mark, star);
    }

    private decorated(this: mut<Members>, events: mut<Completions>, reports: mut<Reports>): boolean {
        if (this.external) {
            return unsupported(this.scanner, reports, "Class");
        }
        const name = this.decorator(events, reports);
        if (name === null) {
            return false;
        }
        if (!this.scanner.kind().same(tokenAt)) {
            return true;
        }
        reports.report(Finding.plain(issueBIND01, this.scanner.span(), name));
        return false;
    }

    private word(
        this: mut<Members>,
        modifier: Modifier,
        decorated: boolean,
        events: mut<Completions>,
        reports: mut<Reports>,
    ): boolean {
        if (decorated) {
            return unsupported(this.scanner, reports, "Decorator");
        }
        if (!reports.admitNodes(chargeClass, 1, this.scanner.span())) {
            return false;
        }
        events.leaf(modifier, this.scanner.span());
        return this.scanner.scan(reports);
    }

    // In a displaced implementation, check the syntax of private methods and constructors.
    // Retain the existence of a private constructor, without its inputs. Keep hooks that
    // affect callers. No import is needed for a discarded member or input.
    member(this: mut<Members>, events: mut<Completions>, reports: mut<Reports>): boolean {
        const start = this.scanner.start();
        const first = events.count();
        const roots = events.rootCount();
        const decorated = this.scanner.kind().same(tokenAt);
        if (decorated && !this.decorated(events, reports)) {
            return false;
        }
        const restricted = keyword(this.scanner, "private") && sameLineMember(this.scanner);
        if (restricted || (keyword(this.scanner, "public") && sameLineMember(this.scanner))) {
            if (!reports.admitNodes(chargeClass, 1, this.scanner.span())) {
                return false;
            }
            events.leaf(restricted ? modifierPrivate : modifierPublic, this.scanner.span());
            if (!this.scanner.scan(reports)) {
                return false;
            }
        }
        const shared = keyword(this.scanner, "static") && staticMember(this.scanner);
        if (shared && !this.word(modifierStatic, decorated, events, reports)) {
            return false;
        }
        const frozen = keyword(this.scanner, "readonly") && sameLineMember(this.scanner);
        // A class without a body has no values.
        if (frozen && shared && this.external) {
            return unsupported(this.scanner, reports, "Class");
        }
        if (frozen && !this.word(modifierReadonly, decorated, events, reports)) {
            return false;
        }
        const prefix = new Prefix(events.rootCount() - roots, decorated ? new Child(1) : null, restricted, frozen);
        const marked = this.scanner.kind().same(tokenStar) || asyncMember(this.scanner);
        const modifier = marked ? this.suspension(decorated ? "Decorator" : frozen ? "Class" : null, reports) : null;
        if (marked && modifier === null) {
            return false;
        }
        const mark = new Opening(start, first, prefix, false, modifier);
        return this.named(mark, shared, events, reports);
    }

    // What stands behind the modifiers.
    private named(
        this: mut<Members>,
        mark: Opening,
        shared: boolean,
        events: mut<Completions>,
        reports: mut<Reports>,
    ): boolean {
        const frozen = mark.prefix.frozen;
        const decorated = mark.prefix.decorator !== null;
        if (!frozen && !decorated && this.scanner.kind().same(tokenLBracket)) {
            return this.operator(mark, shared ? routineStaticMethod : routineMethod, events, reports);
        }
        const initializing = !shared && word(this.scanner.kind()) && this.scanner.wordIs("constructor");
        if (initializing && frozen) {
            return unsupported(this.scanner, reports, "Class");
        }
        const name = this.scanner.span();
        if (!reports.admitNodes(chargeClass, 3, this.scanner.span())) {
            return false;
        }
        if (!memberBinding(this.scanner, events, reports)) {
            return false;
        }
        if (
            decorated &&
            (initializing || (!this.scanner.kind().same(tokenLParen) && !this.scanner.kind().same(tokenLess)))
        ) {
            return unsupported(this.scanner, reports, "Decorator");
        }
        if (initializing) {
            if (!this.scanner.kind().same(tokenLParen)) {
                return failure(
                    this.scanner,
                    reports,
                    "LParen",
                    this.scanner.kind().same(tokenOther) ? "Class" : "Parameters",
                );
            }
            const takes = new InputForms(!this.external, true);
            const inputsAt = events.count();
            if (!this.scanner.scan(reports) || !this.parameters(events, null, takes, reports)) {
                return false;
            }
            // Its presence suppresses the implicit constructor. Its inputs are private.
            if (this.headers && mark.prefix.restricted) {
                events.discard(inputsAt);
            }
            return this.construction(mark, events, reports);
        }
        if (!frozen && (shared || this.scanner.kind().same(tokenLParen) || this.scanner.kind().same(tokenLess))) {
            if (this.external && mark.prefix.restricted) {
                return unsupported(this.scanner, reports, "Class");
            }
            if (!this.callable(shared ? routineStaticMethod : routineMethod, mark, name, events, reports)) {
                return false;
            }
            // A decorated method can still contribute a drop or finish obligation.
            if (this.headers && mark.prefix.restricted && !decorated) {
                events.discard(mark.first);
            }
            return this.next(reports);
        }
        if (mark.suspension !== null) {
            return failure(this.scanner, reports, "LParen", "Parameters");
        }
        if (shared) {
            return this.constant(mark, events, reports);
        }
        return this.field(mark, events, reports);
    }

    requirement(this: mut<Members>, events: mut<Completions>, reports: mut<Reports>): boolean {
        const first = events.count();
        const name = this.scanner.span();
        const mark = new Opening(name.start(), first, plain, false, null);
        if (keyword(this.scanner, "static") && staticMember(this.scanner)) {
            return failure(this.scanner, reports, "BindingName", "Interface");
        }
        if (!reports.admitNodes(chargeInterface, 2, name)) {
            return false;
        }
        if (this.scanner.kind().same(tokenLBracket)) {
            return this.operator(mark, routineRequirement, events, reports);
        }
        return (
            memberBinding(this.scanner, events, reports) &&
            this.callable(routineRequirement, mark, name, events, reports)
        );
    }
}
