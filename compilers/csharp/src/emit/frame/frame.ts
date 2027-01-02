import { type Suggestion, branchRole } from "@program/targets/selection/suggestions";
import type { TypeId } from "@types/rows/type-rows";
import { Requirements } from "../../layout/requirements.js";
import type { Program } from "@program/rows/program";
import { type Homes, nameLocal } from "./bindings.js";
import type { Source } from "./source.js";
import { type Routine, Variable } from "../../tree/routine.js";
import type { Emission } from "@program/targets/control/bodies";
import type { Refusal, SourceSite } from "@program/targets/refusal";
import { Line, type Statement, Declare, Evaluate, Assign, Yield, Raise, Try } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { distinct, identifierKey } from "../../tree/item.js";
import {
    type Expression,
    FieldAccess,
    Invoke,
    Literal,
    Reference,
    Await,
    TextCall,
    MachineUnit,
    CollectionCall,
    placeStep,
    Syntax,
    runtimeCall,
} from "../../tree/expression.js";
import type { Layout } from "../../layout/layout.js";
import { internal } from "../../selection/diagnostic.js";
import { Id } from "@base/identity/id";
import type { Scopes } from "../../layout/scopes.js";
import type { ModuleKey } from "@source/project";
import type { ImplicitlyCopyable } from "@platform/core";
import type { BindingRef, ExpressionRef, StatementRef, Point } from "@core/bodies/structure";

// The store that is written now, and what already belongs to its place.
export class StoredResult implements ImplicitlyCopyable {
    readonly payload: boolean;

    constructor(payload: boolean) {
        this.payload = payload;
    }
}

// The local for the result of an expression. Shared selected it, or the expression initializes it.
export class ResultHome implements ImplicitlyCopyable {
    readonly local: uint32;
    readonly selected: boolean;

    constructor(local: uint32, selected: boolean) {
        this.local = local;
        this.selected = selected;
    }
}

export class Initializing implements ImplicitlyCopyable {
    readonly expression: ExpressionRef;
    readonly local: uint32;

    constructor(expression: ExpressionRef, local: uint32) {
        this.expression = expression;
        this.local = local;
    }
}

export class Growing implements ImplicitlyCopyable {
    readonly store: StatementRef;
    // The replacement ends nothing, so it can add to the old list.
    readonly plain: boolean;

    constructor(store: StatementRef, plain: boolean) {
        this.store = store;
        this.plain = plain;
    }
}

export class ArmBinding implements ImplicitlyCopyable {
    readonly decision: Point;
    readonly taken: boolean;
    readonly subject: uint32;
    readonly arm: uint32;
    readonly local: uint32;

    constructor(decision: Point, taken: boolean, subject: uint32, arm: uint32, local: uint32) {
        this.decision = decision;
        this.taken = taken;
        this.subject = subject;
        this.arm = arm;
        this.local = local;
    }
}

export class Frame {
    names: Suggestion | null;
    growing: Growing | null;
    // The value of the store is only what comes after the old list.
    grown: boolean;
    variants: TypeId[];
    branchDecisions: Point[];
    narrowed: ArmBinding[];
    requests: Requirements;
    scopes: Scopes;
    site: SourceSite;
    homes: Homes;
    routine: Routine;
    emission: Emission;
    finalizers: uint32[];
    issue: Refusal | null;
    line: Line;
    type: Type;
    readers: OpenReader[];
    loops: uint32[];
    loopBlocks: uint32[];
    guards: Map<string, uint32>;
    claimed: uint32 | null;
    samples: Map<string, uint32>;
    // The arguments of the calls around this expression that are references from a property.
    places: uint32;
    performed: uint32 | null;
    // The place behind each copy that a policy makes.
    copies: Map<uint32, uint32>;
    nextLabel: uint32;
    displacedExit: uint32 | null;
    switches: uint32[];
    predeclared: Set<uint32>;
    protectedScopes: Map<uint32, uint32>;
    waiting: Map<uint32, uint32>;
    returnPlace: uint32 | null;
    storedResult: StoredResult | null;
    resultHome: ResultHome | null;
    // The block in front of a choice between two places. A local that holds a reference of one side is declared there, so
    // that the reference lives as long as the choice.
    lead: uint32 | null;
    // The initializer of a local, until its use is written.
    initializing: Initializing | null;
    // The home that already holds the value of the use that is written now.
    received: uint32 | null;

    // body, then finalizer on every way out. Without anything to protect or to do at the end no try is written.
    protect(this: mut<Frame>, body: uint32, finalizer: uint32): void {
        const started = this.routine.blocks[body].nodes.len() !== 0;
        if (started && this.routine.blocks[finalizer].nodes.len() !== 0) {
            this.emit(new Try(body, null, null, finalizer));
        } else {
            this.routine.appendPrefix(started ? body : finalizer);
        }
    }

    emit(this: mut<Frame>, item: owned<Statement>): void {
        if (is<Declare>(item) && this.predeclared.contains(item.variable)) {
            const initial = item.initial;
            if (initial === null || item.usingValue || item.materialized || item.lendInitial) {
                throw new Error("Expected initialization of a direct storage home");
            }
            this.predeclared.remove(item.variable);
            const outer = this.type;
            this.type = this.routine.variables[item.variable].type;
            const target = this.add(new Reference(item.variable));
            this.type = outer;
            this.routine.add(new Assign(target, initial, "="), this.line);
            return;
        }
        this.requests.runtime.statement(item);
        this.routine.add(move(item), this.line);
    }

    // A declaration in front of the choice that is written now, or here if there is none.
    before(this: mut<Frame>, item: owned<Statement>): void {
        const current = this.routine.current;
        const lead = this.lead;
        if (lead !== null) {
            this.routine.enter(lead);
        }
        this.emit(move(item));
        this.routine.enter(current);
    }

    // Both sides are written. Their shared declarations stand in front of this choice, or of the one around it.
    joined(this: mut<Frame>, around: uint32 | null, lead: uint32): void {
        const current = this.routine.current;
        this.lead = around;
        if (around !== null) {
            this.routine.enter(around);
        }
        this.routine.appendPrefix(lead);
        this.routine.enter(current);
    }

    temporary(this: mut<Frame>, type: Type, names: Suggestion): uint32 {
        this.requests.runtime.type(type);
        const index = this.routine.variables.len();
        this.routine.variables.push(new Variable(type, "", this.routine.current));
        nameLocal(this.routine, index, names);
        return index;
    }

    add(this: mut<Frame>, item: owned<Expression>): uint32 {
        const site = this.line;
        return this.value(move(item), site);
    }

    constructor(
        routine: owned<Routine>,
        homes: owned<Homes>,
        requests: owned<Requirements>,
        scopes: owned<Scopes>,
        source: Source,
    ) {
        this.names = null;
        this.emission = source.body.emission(source.cleanup);
        this.requests = move(requests);
        this.scopes = move(scopes);
        this.site = source.body.definition.site;
        this.issue = homes.issue;
        this.homes = move(homes);
        this.routine = move(routine);
        this.finalizers = [];
        this.type = new Type("void");
        this.line = new Line("", 1, 1, true);
        this.variants = [];
        this.branchDecisions = [];
        this.narrowed = [];
        this.growing = null;
        this.grown = false;
        this.loops = [];
        this.loopBlocks = [];
        this.guards = new Map<string, uint32>();
        this.claimed = null;
        this.samples = new Map<string, uint32>();
        this.places = 0;
        this.performed = null;
        this.copies = new Map<uint32, uint32>();
        this.nextLabel = 0;
        this.displacedExit = null;
        this.switches = [];
        this.predeclared = new Set<uint32>();
        this.protectedScopes = new Map<uint32, uint32>();
        this.readers = [];
        this.waiting = new Map<uint32, uint32>();
        this.returnPlace = null;
        this.storedResult = null;
        this.resultHome = null;
        this.lead = null;
        this.initializing = null;
        this.received = null;
    }

    value(this: mut<Frame>, expression: owned<Expression>, site: Line): uint32 {
        const index = this.routine.expressions.len();
        if (is<Reference>(expression) && !expression.constant) {
            this.routine.variables[expression.slot].needed = true;
        }
        this.requests.record(expression, this.site, this.type.address && this.type.refReturn.isEmpty());
        this.routine.expressions.push(move(expression));
        this.routine.expressionSites.push(site);
        this.routine.expressionTypes.push(this.type);
        return index;
    }

    keep(this: mut<Frame>, value: uint32): uint32 {
        return this.hold(value, "", this.names);
    }

    // For a value that the written code reads more than once. A plain local already is such a value.
    once(this: mut<Frame>, value: uint32, mode: string, names: Suggestion | null): uint32 {
        return mode.isEmpty() && this.plainLocal(value) ? value : this.hold(value, mode, names);
    }

    private plainLocal(value: uint32): boolean {
        const expression: borrow<Expression> = this.routine.expressions[value];
        if (!is<Reference>(expression) || !expression.plainLocal()) {
            return false;
        }
        const local = this.routine.variables[expression.slot];
        return (
            local.mode.isEmpty() &&
            local.backing.isEmpty() &&
            !local.captured &&
            !local.type.cell &&
            !local.type.address
        );
    }

    // Another local for the binding of a returned value, used until the caller restores the first one.
    departureLocal(this: mut<Frame>, binding: BindingRef): uint32 {
        const type = this.routine.variables[this.homes.local(binding)].type;
        const local = this.routine.variables.len();
        this.routine.variables.push(new Variable(type, "", this.routine.current));
        this.homes.rebind(binding, local);
        return local;
    }

    declare(this: mut<Frame>, local: uint32, value: uint32): uint32 {
        nameLocal(this.routine, local, this.names);
        const site = this.routine.expressionSites[value];
        this.routine.add(new Declare(local, value, false), site);
        const outer = this.type;
        this.type = this.routine.variables[local].type;
        const result = this.value(new Reference(local), site);
        this.type = outer;
        return result;
    }

    hold(this: mut<Frame>, value: uint32, mode: string, names: Suggestion | null): uint32 {
        const initial = ordinaryLoan(this, value);
        const type = this.routine.expressionTypes[initial];
        const local = this.routine.variables.len();
        this.requests.runtime.type(type);
        // A loan that can be absent has no value to copy. The local is the same reference.
        const form = mode.isEmpty() && type.lentOptional && !type.address ? "in " : mode;
        this.routine.variables.push(new Variable(type, form, this.routine.current));
        nameLocal(this.routine, local, names);
        const site = this.routine.expressionSites[value];
        this.routine.add(new Declare(local, initial, false), site);
        const outer = this.type;
        this.type = type;
        const result = this.value(new Reference(local), site);
        this.type = outer;
        return result;
    }

    finish(this: owned<Frame>, layout: mut<Layout>, program: Program): Routine | Refusal {
        const issue = this.issue;
        if (issue !== null) {
            return issue;
        }
        this.emission.check();
        const site = this.site;
        const { routine, requests, variants } = move(this);
        for (const policy of routine.endPolicies) {
            layout.policies.insert(policy);
        }
        layout.requests = move(requests);
        for (const type of variants) {
            if (layout.select(program, type) === null) {
                return internal("union conversion type", site);
            }
        }
        return move(routine);
    }

    // A protected call has written its result into this home already.
    receives(home: uint32): boolean {
        const received = this.received;
        return received !== null && received === home;
    }
}

// The home that can take a result of this type at once. Any other form is converted first.
export function directHome(frame: Frame, type: Type): uint32 | null {
    const home = frame.resultHome;
    if (home === null || frame.receives(home.local)) {
        return null;
    }
    const local = frame.routine.variables[home.local];
    return local.mode.isEmpty() &&
        local.backing.isEmpty() &&
        !local.conditional &&
        !local.captured &&
        !local.type.address &&
        !local.type.stackOnly &&
        !local.type.view &&
        local.type.keyword === type.keyword
        ? home.local
        : null;
}

// Declare the home without a value. The protected call assigns it.
export function receive(frame: mut<Frame>, home: uint32): uint32 {
    if (frame.predeclared.contains(home)) {
        frame.predeclared.remove(home);
    } else {
        frame.emit(new Declare(home, null, false));
    }
    frame.received = home;
    return frame.add(new Reference(home));
}

// The value reaches its home, which a protected call may have declared already.
export function settle(frame: mut<Frame>, home: uint32, value: uint32): boolean {
    if (!frame.receives(home)) {
        return false;
    }
    const current: borrow<Expression> = frame.routine.expressions[value];
    if (!is<Reference>(current) || !current.plainLocal() || current.slot !== home) {
        const outer = frame.type;
        frame.type = frame.routine.variables[home].type;
        const target = frame.add(new Reference(home));
        frame.type = outer;
        frame.emit(new Assign(target, value, "="));
    }
    return true;
}

export function mark(source: Source, site: SourceSite): Line {
    const program: borrow<Program> = source.program;
    for (let i: uint32 = 0; i < program.modules(); i += 1) {
        const id = new Id<ModuleKey>(i);
        const row = program.module(id);
        if (row.packageInstance === site.instance && row.name === site.source) {
            const at = program.position(id, site.start);
            return new Line(row.path, at.line + 1, at.column + 1, row.language() || program.driverModule(id));
        }
    }
    return new Line("", 1, 1, true);
}

export class ReaderExit implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly loop: StatementRef;
    readonly breaking: boolean;
    constructor(position: uint32, loop: StatementRef, breaking: boolean) {
        this.position = position;
        this.loop = loop;
        this.breaking = breaking;
    }
}

export class OpenReader {
    readonly selector: uint32;
    readonly loops: uint32;
    exits: ReaderExit[];
    constructor(selector: uint32, loops: uint32) {
        this.selector = selector;
        this.loops = loops;
        this.exits = [];
    }
}

export function discard(frame: mut<Frame>, value: uint32): void {
    const previous = frame.performed;
    if (previous !== null && previous === value) {
        frame.performed = null;
        return;
    }
    const type = frame.routine.expressionTypes[value];
    const item: borrow<Expression> = frame.routine.expressions[value];
    if (is<Literal>(item) && item.type.keyword === "bool") {
        return;
    }
    if (type.keyword === "void" || is<Invoke | Await | TextCall | MachineUnit | CollectionCall>(item)) {
        frame.emit(new Evaluate(value));
    } else {
        const ignored = frame.add(new Syntax(["_ = ", ""], [value]));
        frame.emit(new Evaluate(ignored));
    }
}

export function finishNever(frame: mut<Frame>, value: uint32): void {
    discard(frame, value);
    const unreachable = frame.add(new Syntax(["new global::System.Diagnostics.UnreachableException()"], []));
    frame.emit(new Raise(unreachable));
}

// A range of raw memory that stays in its statement, or in a local that is a ref struct, needs no memory manager.
export function callOnly(frame: mut<Frame>, value: uint32): void {
    let row: mut<Expression> = frame.routine.expressions[value];
    if (is<Invoke>(row) && row.native && !row.callOnly) {
        row.callOnly = true;
        const method = row.method;
        const count = frame.requests.retained.get(method);
        if (count === null || count === 0) {
            throw new Error("Missing native use for a call-local range");
        }
        frame.requests.retained.set(method, count - 1);
    }
}

// A field can hold a concrete cell. Saved addresses and projection bases carry Loan<T>.
export function ordinaryLoan(frame: mut<Frame>, value: uint32): uint32 {
    const type = frame.routine.expressionTypes[value];
    if (!type.address || !type.cell) {
        return value;
    }
    const outer = frame.type;
    frame.type = type;
    frame.type.cell = false;
    frame.requests.runtime.addresses = true;
    const loan = frame.add(runtimeCall("Loan", [".Of(", ")"], [value]));
    frame.type = outer;
    return loan;
}

// What reads the place of a stored loan. A loan of `T | null` has no place if the value is absent.
export function loanContent(type: Type): string {
    if (type.lentOptional) {
        return ".OrAbsent()";
    }
    return type.cell ? ".value" : ".Value";
}

// The value behind a stored loan. A performed call has no value to read any more.
export function loaded(frame: mut<Frame>, value: uint32): uint32 {
    const type = frame.routine.expressionTypes[value];
    const performed = frame.performed;
    if (!type.address || !type.refReturn.isEmpty() || (performed !== null && performed === value)) {
        return value;
    }
    const outer = frame.type;
    frame.type = type;
    frame.type.address = false;
    frame.type.cell = false;
    const result = frame.add(placeStep(["", loanContent(type)], [value]));
    frame.type = outer;
    return result;
}

export function formalInput(frame: Frame, slot: uint32): boolean {
    for (const input of frame.routine.inputs) {
        if (input === slot) {
            return true;
        }
    }
    return false;
}

export function stableHome(frame: mut<Frame>, slot: uint32): void {
    const local = frame.routine.variables[slot];
    if (
        !local.localStorage ||
        !local.backing.isEmpty() ||
        !local.mode.isEmpty() ||
        local.type.address ||
        local.type.stackOnly ||
        local.type.view
    ) {
        return;
    }
    const receiver = frame.routine.receiver;
    const formal = (receiver !== null && receiver === slot) || formalInput(frame, slot);
    const backing = formal ? distinct(identifierKey(local.name) + "Cell", frame.routine.taken) : local.name;
    frame.routine.variables[slot].backing = backing;
}

// The receiver of a struct constructor moves into a cell, and the constructor becomes a factory.
export function factoryHome(frame: mut<Frame>, slot: uint32): void {
    const local = frame.routine.variables[slot];
    if (!local.backing.isEmpty() || local.type.address || local.type.indirect || local.type.stackOnly) {
        return;
    }
    const backing = local.name;
    frame.routine.variables[slot].backing = backing;
    frame.routine.explicitReceiver = true;
    frame.requests.runtime.addresses = true;
}

export function acrossReader(frame: mut<Frame>, exit: ReaderExit): boolean {
    const depth = frame.readers.len();
    if (depth === 0) {
        return false;
    }
    const index = depth - 1;
    if (exit.position >= frame.readers[index].loops) {
        return false;
    }
    const slot = frame.readers[index].selector;
    const code = frame.readers[index].exits.len() + 2;
    frame.readers[index].exits.push(exit);
    const selector = frame.add(new Reference(slot));
    const value = frame.add(new Syntax([`${code}U`], []));
    frame.emit(new Assign(selector, value, "="));
    frame.emit(new Yield(null));
    return true;
}

export function retainLocal(frame: mut<Frame>, home: uint32, descriptor: uint32): void {
    const name = frame.routine.variables[home].name;
    frame.routine.variables[home].backing = name;
    frame.requests.runtime.addresses = true;
    frame.emit(new Declare(home, descriptor, false));
}

// Both sides give their value to one local of the current type.
export function chosen(frame: mut<Frame>, yes: uint32, first: uint32, no: uint32, second: uint32): uint32 {
    const type = frame.type;
    const temp = frame.temporary(type, frame.names ?? branchRole.names(null));
    frame.emit(new Declare(temp, null, false));
    const result = frame.add(new Reference(temp));
    frame.routine.enter(yes);
    frame.emit(new Assign(result, first, "="));
    frame.routine.leave();
    frame.routine.enter(no);
    frame.emit(new Assign(result, second, "="));
    frame.routine.leave();
    return result;
}

// A value that one side makes and lends lives as long as the reference: the function declares its local.
function outlive(frame: mut<Frame>, side: uint32, value: uint32): void {
    const row: borrow<Expression> = frame.routine.expressions[value];
    if (is<Reference>(row)) {
        const slot: uint32 = row.slot;
        const local = frame.routine.variables[slot];
        if (!row.constant && local.scope >= side && local.mode.isEmpty() && !local.type.address) {
            frame.routine.variables[slot].conditional = true;
            frame.routine.variables[slot].needed = true;
        }
    } else if (is<FieldAccess>(row)) {
        const receiver: uint32 = row.receiver;
        outlive(frame, side, receiver);
    } else if (is<Syntax>(row) && row.projection && row.children.len() !== 0) {
        const base: uint32 = row.children[0];
        outlive(frame, side, base);
    }
}

// Both sides give their place to one local that holds a reference for reading.
export function joinReads(frame: mut<Frame>, yes: uint32, first: uint32, no: uint32, second: uint32): uint32 {
    const type = frame.type;
    const element = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
    frame.type = new Type(`global::Tsonic.Runtime.Ref<${element}>`);
    frame.type.stackOnly = true;
    frame.requests.runtime.readJoin = true;
    const slot = frame.temporary(frame.type, frame.names ?? branchRole.names(null));
    frame.routine.confine(slot);
    outlive(frame, yes, first);
    outlive(frame, no, second);
    frame.before(new Declare(slot, null, false));
    const local = frame.add(new Reference(slot));
    frame.routine.enter(yes);
    const a = frame.add(new Syntax(["new(in ", ")"], [first]));
    frame.emit(new Assign(local, a, "="));
    frame.routine.leave();
    frame.routine.enter(no);
    const b = frame.add(new Syntax(["new(in ", ")"], [second]));
    frame.emit(new Assign(local, b, "="));
    frame.routine.leave();
    frame.type = type;
    return local;
}
