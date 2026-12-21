import type { Instance } from "../check/instances.js";
import type { BodyBuilder } from "../check/contexts.js";
import type { NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { ChargeSite } from "../model/limits.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { ScalarValue } from "../types/value.js";

type Argument = ScalarValue | Location | null;

class Location {
    readonly kind: "Location" = "Location";
    readonly owner: Activation;
    readonly role: "Local" | "Parameter";
    readonly slot: uint32;

    constructor(owner: Activation, role: "Local" | "Parameter", slot: uint32) {
        this.owner = owner;
        this.role = role;
        this.slot = slot;
    }
}

function location(argument: Argument): argument is Location {
    return argument !== null && argument !== true && argument !== false && argument !== "Absence"
        && argument.kind === "Location";
}

class Cursor {
    readonly site: NodeId;
    position: uint32 = 0;
    phase: "Start" | "Test" | "Body" | "Step" = "Start";

    constructor(site: NodeId) { this.site = site; }
}

type Awaiting = "Statement" | "Test" | "Return";

export class Activation {
    instance: Instance | null = null;
    private readonly control = new List<Cursor>();
    private readonly argumentsList = new List<Argument>();
    private slots: PairIndex | null = null;
    private values: List<ScalarValue | null> | null = null;
    private awaiting: Awaiting = "Statement";
    private taken = false;
    private started = false;
    private returned = false;
    private result: ScalarValue | null = null;

    argument(this: mut<Activation>, value: ScalarValue): void {
        this.argumentsList.append(value);
    }

    borrow(this: mut<Activation>, caller: Activation, builder: BodyBuilder, node: NodeId): boolean {
        const original = builder.action(node);
        if (original?.kind === "ParameterRead") {
            const input = caller.argumentsList.at(original.parameter);
            if (input === null) throw new Error("Borrow of empty parameter");
            this.argumentsList.append(location(input) ? input : new Location(caller, "Parameter", original.parameter));
        } else if (original?.kind === "LocalRead" && caller.slots !== null && caller.values !== null) {
            const slot = caller.slots.lookup(original.local.index(), 0);
            if (slot === null) throw new Error("Missing borrowed storage");
            this.argumentsList.append(new Location(caller, "Local", slot));
        } else return false;
        return true;
    }

    parameter(slot: uint32): ScalarValue {
        const value = this.argumentsList.at(slot);
        const stored = !location(value) ? value : value.role === "Parameter"
            ? value.owner.argumentsList.at(value.slot) : value.owner.values?.at(value.slot) ?? null;
        if (stored === null || location(stored)) throw new Error("Uninitialized argument");
        return stored;
    }

    consume(this: mut<Activation>, slot: uint32): void {
        const input = this.argumentsList.at(slot);
        if (input === null || location(input)) throw new Error("Missing owned parameter");
        this.argumentsList.replace(slot, null);
    }

    replace(this: mut<Activation>, slot: uint32, value: ScalarValue): void {
        const target = this.argumentsList.at(slot);
        if (!location(target)) this.argumentsList.replace(slot, value);
        else if (target.role === "Parameter") target.owner.argumentsList.replace(target.slot, value);
        else {
            const locals = target.owner.values;
            if (locals === null) throw new Error("Missing borrowed storage");
            locals.replace(target.slot, value);
        }
    }

    bind(this: mut<Activation>, node: NodeId, value: ScalarValue | null): void {
        if (this.slots === null) this.slots = new PairIndex();
        if (this.values === null) this.values = new List<ScalarValue | null>();
        const previous = this.slots.insert(node.index(), 0, this.values.count());
        if (previous === null) this.values.append(value);
        else this.values.replace(previous, value);
    }

    local(node: NodeId): ScalarValue {
        const slot = this.slots?.lookup(node.index(), 0);
        const value = slot === null || slot === undefined ? null : this.values?.at(slot);
        if (value === null || value === undefined) throw new Error("Missing checked local");
        return value;
    }

    depth(): uint32 { return this.control.count(); }
    output(): ScalarValue | null { return this.result; }

    receive(this: mut<Activation>, value: ScalarValue | null): void {
        if (this.awaiting === "Test") {
            if (value !== true && value !== false) throw new Error("Expected checked test");
            this.taken = value;
        } else if (this.awaiting === "Return") {
            this.returned = true;
            this.result = value;
        }
        this.awaiting = "Statement";
    }

    private enter(this: mut<Activation>, syntax: Syntax, site: NodeId, origin: ChargeSite, depth: uint32,
        reports: mut<Reports>): boolean {
        const span = syntax.span(site);
        const edge = new ChargeSite(span.key(), span, "constant", origin);
        if (!reports.admitOperation(edge) || !reports.admitEvaluation(edge, depth + this.depth(), true, 16)) return false;
        this.control.append(new Cursor(site));
        return true;
    }

    next(this: mut<Activation>, syntax: Syntax, builder: BodyBuilder, body: NodeId, origin: ChargeSite, depth: uint32,
        reports: mut<Reports>): NodeId | null {
        if (!this.started) {
            this.started = true;
            if (!this.enter(syntax, body, origin, depth, reports)) return null;
        }
        while (!this.returned && this.control.count() !== 0) {
            const cursor = this.control.at(this.control.count() - 1);
            const site = cursor.site;
            const kind = syntax.kind(site);
            if (kind === "Block") {
                if (cursor.position === syntax.childCount(site)) this.control.pop();
                else {
                    const child = syntax.child(site, cursor.position);
                    cursor.position += 1;
                    if (!this.enter(syntax, child, origin, depth, reports)) return null;
                }
                continue;
            }
            if (kind === "If") {
                if (cursor.phase === "Start") {
                    cursor.phase = "Body";
                    this.awaiting = "Test";
                    return syntax.child(site, 0);
                }
                this.control.pop();
                const branch = this.taken ? 1 : 2;
                if (syntax.childCount(site) > branch && !this.enter(syntax, syntax.child(site, branch), origin, depth, reports)) return null;
                continue;
            }
            if (kind === "While" || kind === "For") {
                if (cursor.phase === "Start") {
                    cursor.phase = "Test";
                    const initializer = syntax.loopInitializer(site);
                    if (initializer !== null) return initializer;
                }
                if (cursor.phase === "Test") {
                    cursor.phase = "Body";
                    const test = syntax.loopTest(site);
                    if (test !== null) {
                        this.awaiting = "Test";
                        return test;
                    }
                    this.taken = true;
                }
                if (cursor.phase === "Body") {
                    if (!this.taken) this.control.pop();
                    else {
                        cursor.phase = "Step";
                        if (!this.enter(syntax, syntax.loopBody(site), origin, depth, reports)) return null;
                    }
                    continue;
                }
                cursor.phase = "Test";
                const step = syntax.loopStep(site);
                if (step !== null) return step;
                continue;
            }
            this.control.pop();
            if (kind === "Return") {
                if (syntax.childCount(site) === 0) this.returned = true;
                else {
                    this.awaiting = "Return";
                    return syntax.child(site, 0);
                }
            } else if (kind === "Continue" || kind === "Break") {
                const jump = builder.action(site);
                if (jump?.kind !== kind) throw new Error("Missing checked loop edge");
                while (this.control.at(this.control.count() - 1).site.index() !== jump.target.index()) {
                    if (!reports.admitWork("constant", 1, syntax.span(site))) return null;
                    this.control.pop();
                }
                if (kind === "Break") this.control.pop();
            } else return site;
        }
        return null;
    }
}
