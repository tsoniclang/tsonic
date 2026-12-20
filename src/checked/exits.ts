import type { Bindings } from "../binding/scopes.js";
import type { Bodies, CheckedBody, ScopeExits } from "../check/contexts.js";
import { Control } from "../check/control.js";
import type { ExitKind } from "../check/operations.js";
import type { uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { ProgramData } from "./data.js";
import type { ContextRef, NodeRef, ScopeRef } from "./references.js";

class LoopRange {
    readonly outer: uint32;
    readonly first: uint32;
    breaks: uint32 = 0;

    constructor(outer: uint32, first: uint32) {
        this.outer = outer;
        this.first = first;
    }
}

export function checkExits(syntax: Syntax, bindings: Bindings, bodies: Bodies, body: CheckedBody): void {
    const control = new Control(syntax, body.body());
    const root = body.root();
    let count: uint32 = 0;
    let next: uint32 = 0;
    let stream: uint32 = 0;
    const loops = new List<LoopRange>();
    while (true) {
        const point = control.point();
        if (point === "End") break;
        if (point === "Open") {
            const node = control.statement();
            if (syntax.kind(node) === "For") {
                const scope = bindings.scopeOf(node);
                if (scope.index() !== body.scope().index() + count || bindings.blockNode(scope).index() !== node.index()
                    || bindings.ownerOf(scope)?.index() !== body.declaration().index()) throw new Error("Wrong loop binding");
                count += 1;
            }
            loops.append(new LoopRange(stream, next));
            stream = 0;
            const initial = syntax.loopInitializer(node);
            const stop = initial !== null && next < root.exitCount() && root.exit(next).source.index() === initial.index();
            if (stop) {
                if (!control.live() || root.exit(next).kind !== "NoReturn") throw new Error("Invalid initializer exit");
                stream += 1;
                next += 1;
            }
            const action = bodies.actionAt(node);
            if (action?.kind !== "Branch") throw new Error("Unclosed loop");
            if (!stop && control.live() && action.outcome === "Neither") {
                const exit = root.exit(next);
                if (exit.kind !== "NoReturn" || exit.source.index() !== node.index()) throw new Error("Invalid test exit");
                stream += 1;
                next += 1;
            }
            control.open(stop, action.outcome);
            continue;
        }
        if (point === "Back") {
            const node = control.loop();
            if (node === null) throw new Error("Missing loop");
            const range = loops.pop();
            const step = syntax.loopStep(node);
            if (step !== null && next < root.exitCount() && root.exit(next).source.index() === step.index()) {
                if (!control.stepLive() || root.exit(next).kind !== "NoReturn") throw new Error("Invalid loop update exit");
                next += 1;
            }
            const terminals = next - range.first;
            if (syntax.kind(node) === "For") {
                const scope = body.exits(bindings.scopeOf(node));
                if (scope === null || scope.block.index() !== node.index() || scope.first !== 0
                    || scope.after !== terminals + range.breaks || scope.normal !== control.skips()) throw new Error("Crossed loop exits");
            }
            stream = range.outer + terminals;
            control.close(false);
            continue;
        }
        if (point === "Enter") {
            const node = control.statement();
            const scope = bindings.scopeOf(node);
            if (scope.index() !== body.scope().index() + count || bindings.blockNode(scope).index() !== node.index()
                || bindings.ownerOf(scope)?.index() !== body.declaration().index()) throw new Error("Wrong block binding");
            count += 1;
            control.enter(stream);
            continue;
        }
        if (point === "Leave") {
            const closed = control.leave();
            const exits = body.exits(bindings.scopeOf(closed.node));
            if (exits === null || exits.block.index() !== closed.node.index()
                || exits.first !== closed.first || exits.after !== stream || exits.normal !== control.live()) {
                throw new Error("Crossed scope exits");
            }
            continue;
        }
        if (point === "Alternate") {
            control.alternate();
            continue;
        }
        if (point === "Join") {
            control.join();
            continue;
        }
        const statement = control.statement();
        const kind = syntax.kind(statement);
        if (kind === "Break" || kind === "Continue") {
            const action = bodies.actionAt(statement);
            if (action?.kind !== kind || action.target.index() !== control.loop()?.index()) throw new Error("Unbound jump");
            if (control.live()) {
                stream += 1;
                if (kind === "Break") loops.at(loops.count() - 1).breaks += 1;
            }
            control.jump(kind);
            control.advance(true, null);
            continue;
        }
        const exit = next < root.exitCount() ? root.exit(next) : null;
        const terminal = exit !== null && exit.source.index() === statement.index();
        if (terminal) {
            if (!control.live() || exit.kind === "Normal" || (exit.kind === "Return" && kind !== "Return")) {
                throw new Error("Invalid terminal statement");
            }
            next += 1;
            stream += 1;
        } else if (control.live() && kind === "Return") throw new Error("Skipped return exit");
        const action = bodies.actionAt(statement);
        if (kind === "If" && (action?.kind !== "Branch"
            || (control.live() && (action.outcome === "Neither") !== terminal))) throw new Error("Unclosed branch");
        control.advance(terminal, action?.kind === "Branch" ? action.outcome : null);
    }
    if (control.live()) {
        const exit = root.exit(next);
        if (exit.kind !== "Normal" || exit.source.index() !== body.body().index()) throw new Error("Missing fallthrough");
        next += 1;
    }
    if (count !== body.scopeCount() || next !== root.exitCount()) throw new Error("Unconsumed body exit");
}

export class CheckedExit {
    readonly #block: NodeRef;
    readonly #scope: ScopeRef;
    readonly #context: ContextRef;
    readonly #reason: ExitKind;
    readonly #source: NodeRef;

    constructor(reason: ExitKind, source: NodeRef, block: NodeRef, scope: ScopeRef, context: ContextRef) {
        this.#source = source;
        this.#reason = reason;
        this.#block = block;
        this.#scope = scope;
        this.#context = context;
    }

    kind(): ExitKind { return this.#reason; }
    source(): NodeRef { return this.#source; }
    block(): NodeRef { return this.#block; }
    scope(): ScopeRef { return this.#scope; }
    context(): ContextRef { return this.#context; }
    cleanupCount(): uint32 { return 0; }
}

export class ExitRange {
    readonly #data: ProgramData;
    readonly #body: ScopeExits;
    readonly #scope: ScopeRef;
    readonly #context: ContextRef;

    constructor(data: ProgramData, body: ScopeExits, scope: ScopeRef, context: ContextRef) {
        this.#data = data;
        this.#body = body;
        this.#scope = scope;
        this.#context = context;
    }

    count(): uint32 { return this.#body.exitCount(); }

    at(position: uint32): CheckedExit {
        const exit = this.#body.exit(position);
        const source = this.#data.refs.issue("node", exit.source.index());
        const block = this.#data.refs.issue("node", this.#body.block.index());
        return new CheckedExit(exit.kind, source, block, this.#scope, this.#context);
    }
}
