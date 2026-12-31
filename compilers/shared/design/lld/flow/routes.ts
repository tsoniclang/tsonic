/** [lld]
 * Owns: The open scopes, loops and protected regions, where each way out arrives, which way out is also a way to a
 *   handler, and what waits for a finalizer
 * Excludes: Meaning of a fact
 */

import { design } from "../design.js";
import type { Id } from "../base/identity/id.js";
import type { IdList } from "../base/identity/list.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { type Facts } from "./facts.js";
import { type Merge, Paths } from "./paths.js";

class Exit implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Exit): boolean {
        design();
    }
}
const exitBreak = new Exit("break");
const exitContinue = new Exit("continue");
const exitReturn = new Exit("return");
const exitError = new Exit("error");
const exitClosed = new Exit("closed");

class Route implements ImplicitlyCopyable {
    private readonly exit: Exit;
    private readonly loops: uint32;

    constructor(exit: Exit, loops: uint32) {
        this.exit = exit;
        this.loops = loops;
    }

    same(other: Route): boolean {
        design();
    }

    jumps(): boolean {
        design();
    }

    beyond(): Route | null {
        design();
    }

    past(loops: uint32): Route {
        design();
    }
}

export type { Route };
export const routeBreak = new Route(exitBreak, 0);
export const routeContinue = new Route(exitContinue, 0);
export const routeReturn = new Route(exitReturn, 0);
export const routeError = new Route(exitError, 0);
export const routeClosed = new Route(exitClosed, 0);

export interface Passage<K, V> {
    admit(this: mut<this>, work: uint32): boolean;
    both(this: mut<this>, key: Id<K>, path: Id<V>, end: Id<V>): Id<V>;
}

export function gather<K, V, R extends Merge<K, V> & Passage<K, V>>(
    paths: mut<Paths<K, V>>,
    facts: Facts<K, V>,
    rule: mut<R>,
): boolean {
    design();
}

export class Detached implements ImplicitlyCopyable {
    readonly active: boolean;
    readonly floor: uint32;

    constructor(active: boolean, floor: uint32) {
        design();
    }
}

export class Routes<K, V> {
    active: boolean;

    constructor() {
        design();
    }

    detach(this: mut<Routes<K, V>>): Detached {
        design();
    }

    attach(this: mut<Routes<K, V>>, mark: Detached): void {
        design();
    }

    isolate(this: mut<Routes<K, V>>): void {
        design();
    }
    connect(this: mut<Routes<K, V>>): void {
        design();
    }

    /** [lld] Number of open loops for comparing resolved jumps to a lexical boundary. */
    loopDepth(): uint32 {
        design();
    }

    go<R extends Merge<K, V> & Passage<K, V>>(
        this: mut<Routes<K, V>>,
        route: Route,
        facts: Facts<K, V>,
        rule: mut<R>,
    ): void {
        design();
    }

    depth(): uint32 {
        design();
    }

    openScope(this: mut<Routes<K, V>>): void {
        design();
    }

    hold(this: mut<Routes<K, V>>): void {
        design();
    }

    holdAt(this: mut<Routes<K, V>>, position: uint32): void {
        design();
    }

    closeScope<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, facts: Facts<K, V>, rule: mut<R>): void {
        design();
    }

    leave<R extends Merge<K, V> & Passage<K, V>>(
        this: mut<Routes<K, V>>,
        route: Route,
        facts: Facts<K, V>,
        rule: mut<R>,
    ): void {
        design();
    }

    openLoop(this: mut<Routes<K, V>>, mark: uint32): void {
        design();
    }

    step<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, facts: mut<Facts<K, V>>, rule: mut<R>): void {
        design();
    }

    closeLoop(this: mut<Routes<K, V>>, facts: mut<Facts<K, V>>, retry: boolean): void {
        design();
    }

    openGuard(this: mut<Routes<K, V>>, mark: uint32, handler: boolean, finalizer: boolean): void {
        design();
    }

    handler<R extends Merge<K, V> & Passage<K, V>>(
        this: mut<Routes<K, V>>,
        facts: mut<Facts<K, V>>,
        rule: mut<R>,
    ): void {
        design();
    }

    finalizer<R extends Merge<K, V> & Passage<K, V>>(
        this: mut<Routes<K, V>>,
        facts: mut<Facts<K, V>>,
        rule: mut<R>,
    ): void {
        design();
    }

    closeGuard<R extends Merge<K, V> & Passage<K, V>>(
        this: mut<Routes<K, V>>,
        facts: mut<Facts<K, V>>,
        rule: mut<R>,
        written: IdList<K>,
        from: uint32,
    ): void {
        design();
    }
}
