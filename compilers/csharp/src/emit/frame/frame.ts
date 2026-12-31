import type { TypeId } from "@types/rows/type-rows";
import { Requirements } from "../../layout/requirements.js";
import type { Program } from "@program/rows/program";
import type { Homes } from "./bindings.js";
import type { Source } from "./source.js";
import { type Routine, Variable } from "../../tree/routine.js";
import type { Emission } from "@program/targets/control/bodies";
import { type Refusal, siteOf, type SourceSite } from "@program/targets/refusal";
import { Line, type Statement, Declare, Evaluate, Assign, Yield, Goto, Raise } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { distinct } from "../../tree/item.js";
import {
    type Expression,
    Invoke,
    Reference,
    Await,
    TextCall,
    MachineUnit,
    CollectionCall,
    placeStep,
    Syntax,
} from "../../tree/expression.js";
import type { Layout } from "../../layout/layout.js";
import { internal } from "../../selection/diagnostic.js";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import type { ImplicitlyCopyable } from "@platform/core";
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import { FinalizeAt } from "@program/targets/control/events";

// The store that is written now, and what already belongs to its place.
export class Growing implements ImplicitlyCopyable {
    readonly store: StatementRef;
    // The binding of a compound store that holds the old text, if the store may extend it.
    readonly old: BindingRef | null;
    // The replacement ends nothing, so it can add to the old list.
    readonly plain: boolean;

    constructor(store: StatementRef, old: BindingRef | null, plain: boolean) {
        this.store = store;
        this.old = old;
        this.plain = plain;
    }
}

export class Frame {
    growing: Growing | null;
    // The value of the store is only what comes after the old list.
    grown: boolean;
    variants: TypeId[];
    requests: Requirements;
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
    performed: uint32 | null;
    nextLabel: uint32;
    switches: uint32[];
    protectedScopes: Set<uint32>;
    joins: FinalizerJoin[];
    waiting: Map<uint32, uint32>;
    pendingResults: Set<uint32>;
    returnPlace: uint32 | null;
    storedResult: boolean;
    resultHome: uint32 | null;

    emit(this: mut<Frame>, item: owned<Statement>): void {
        this.requests.runtime.statement(item);
        this.routine.add(move(item), this.line);
    }

    temporary(this: mut<Frame>, type: Type, stem: string): uint32 {
        this.requests.runtime.type(type);
        const index = this.routine.variables.len();
        let local = new Variable(type, "", this.routine.current);
        local.name = distinct(stem, this.routine.taken);
        this.routine.variables.push(local);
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
        site: SourceSite,
        emission: owned<Emission>,
    ) {
        this.emission = move(emission);
        this.requests = move(requests);
        this.site = site;
        this.issue = homes.issue;
        this.homes = move(homes);
        this.routine = move(routine);
        this.finalizers = [];
        this.type = new Type("void");
        this.line = new Line("", 1, 1, true);
        this.variants = [];
        this.growing = null;
        this.grown = false;
        this.loops = [];
        this.loopBlocks = [];
        this.guards = new Map<string, uint32>();
        this.claimed = null;
        this.samples = new Map<string, uint32>();
        this.performed = null;
        this.nextLabel = 0;
        this.switches = [];
        this.protectedScopes = new Set<uint32>();
        this.readers = [];
        this.joins = [];
        this.waiting = new Map<uint32, uint32>();
        this.pendingResults = new Set<uint32>();
        this.returnPlace = null;
        this.storedResult = false;
        this.resultHome = null;
    }

    value(this: mut<Frame>, expression: owned<Expression>, site: Line): uint32 {
        const index = this.routine.expressions.len();
        this.requests.record(expression, this.site, this.type.address && this.type.refReturn.isEmpty());
        this.routine.expressions.push(move(expression));
        this.routine.expressionSites.push(site);
        this.routine.expressionTypes.push(this.type);
        return index;
    }

    keep(this: mut<Frame>, value: uint32): uint32 {
        return this.hold(value, "");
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
        this.routine.variables[local].name = distinct("value", this.routine.taken);
        const site = this.routine.expressionSites[value];
        this.routine.add(new Declare(local, value, false), site);
        const outer = this.type;
        this.type = this.routine.variables[local].type;
        const result = this.value(new Reference(local), site);
        this.type = outer;
        return result;
    }

    hold(this: mut<Frame>, value: uint32, mode: string): uint32 {
        const type = this.routine.expressionTypes[value];
        const local = this.routine.variables.len();
        let variable = new Variable(type, mode, this.routine.current);
        variable.name = distinct("value", this.routine.taken);
        this.requests.runtime.type(type);
        this.routine.variables.push(variable);
        const site = this.routine.expressionSites[value];
        this.routine.add(new Declare(local, value, false), site);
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
}

export function mark(source: Source, site: SourceSite): Line {
    const program: borrow<Program> = source.program;
    const start = source.layout.shapes.selected.facts.driver.start;
    if (start !== null) {
        // The module of the driver is generated. No file bears its label.
        const generated = siteOf(program, program.instance(start).origin);
        if (generated.instance === site.instance && generated.source === site.source) {
            return new Line("", 1, 1, true);
        }
    }
    for (let i: uint32 = 0; i < program.modules(); i += 1) {
        const id = new Id<ModuleKey>(i);
        const row = program.module(id);
        if (row.packageInstance === site.instance && row.name === site.source) {
            const at = program.position(id, site.start);
            return new Line(row.path, at.line + 1, at.column + 1, row.language());
        }
    }
    return new Line("", 1, 1, true);
}

export class FinalizerJoin {
    readonly body: uint32;
    readonly label: uint32;
    readonly selector: uint32 | null;
    results: Set<uint32>;
    jumped: boolean;

    constructor(body: uint32, label: uint32, selector: uint32 | null) {
        this.body = body;
        this.label = label;
        this.selector = selector;
        this.results = new Set<uint32>();
        this.jumped = false;
    }
}

export class ReaderExit implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly loop: StatementRef | null;
    readonly breaking: boolean;
    constructor(position: uint32, loop: StatementRef | null, breaking: boolean) {
        this.position = position;
        this.loop = loop;
        this.breaking = breaking;
    }
}

export class OpenReader {
    readonly selector: uint32;
    readonly loops: uint32;
    readonly joins: uint32;
    exits: ReaderExit[];
    constructor(selector: uint32, loops: uint32, joins: uint32) {
        this.selector = selector;
        this.loops = loops;
        this.joins = joins;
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
    const result = frame.add(placeStep(["", ".Value"], [value]));
    frame.type = outer;
    return result;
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
    const backing = distinct(local.name, frame.routine.taken);
    frame.routine.variables[slot].backing = backing;
}

// The receiver of a struct constructor moves into a cell, and the constructor becomes a factory.
export function factoryHome(frame: mut<Frame>, slot: uint32): void {
    const local = frame.routine.variables[slot];
    if (!local.backing.isEmpty() || local.type.address || local.type.indirect || local.type.stackOnly) {
        return;
    }
    const backing = distinct(local.name, frame.routine.taken);
    frame.routine.variables[slot].backing = backing;
    frame.routine.explicitReceiver = true;
    frame.requests.runtime.addresses = true;
}

export function selectContext(frame: mut<Frame>, selector: uint32 | null, context: uint32): void {
    if (selector !== null) {
        const place = frame.add(new Reference(selector));
        const choice = frame.add(new Syntax([`${context}U`], []));
        frame.emit(new Assign(place, choice, "="));
    }
}

export function redirect(
    frame: mut<Frame>,
    destination: FinalizeAt,
    payload: uint32 | null,
    result: uint32 | null,
    prefix: uint32 | null,
): boolean {
    let i = frame.joins.len();
    while (i !== 0) {
        i -= 1;
        if (frame.joins[i].body !== destination.body.position) {
            continue;
        }
        if (payload !== null && result !== null) {
            const place = frame.add(new Reference(result));
            frame.emit(new Assign(place, payload, "="));
        }
        if (prefix !== null) {
            frame.routine.appendPrefix(prefix);
        }
        const selector = frame.joins[i].selector;
        selectContext(frame, selector, destination.context);
        if (prefix !== null) {
            jumpToJoin(frame, i);
        }
        return true;
    }
    return false;
}

export function acrossReader(frame: mut<Frame>, exit: ReaderExit): boolean {
    const depth = frame.readers.len();
    if (depth === 0) {
        return false;
    }
    const index = depth - 1;
    const limit = exit.loop === null ? frame.readers[index].joins : frame.readers[index].loops;
    if (exit.position >= limit) {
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

export function jumpToJoin(frame: mut<Frame>, position: uint32): void {
    if (!acrossReader(frame, new ReaderExit(position, null, false))) {
        frame.joins[position].jumped = true;
        const label = frame.joins[position].label;
        frame.emit(new Goto(label));
    }
}

export function retainLocal(frame: mut<Frame>, home: uint32, descriptor: uint32): void {
    const name = frame.routine.variables[home].name;
    frame.routine.variables[home].backing = name;
    frame.requests.runtime.addresses = true;
    frame.emit(new Declare(home, descriptor, false));
}
