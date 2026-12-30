/** [lld]
 * Owns: Expected result, input declarations, the callable being checked and the temporary construction boundary
 * Excludes: Candidate selection
 * Obtain the scope of the checked declaration when creating a context. A closure inherits its lexical
 * domain. A value observation is obtained from the current region, never by changing the scope of the
 * whole body.
 */

import type { ScopeId, Subject } from "../../types/formation/bounds.js";
import { design } from "../../design.js";
import type { Environment } from "../../types/rows/environments.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type Region } from "../../flow/regions.js";
import { Routes } from "../../flow/routes.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Releases } from "../../signatures/relations/releases.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import type { ExpressionId } from "../rows/expressions.js";
import type { BodyResult, TypedBody, TypedRows } from "../rows/body.js";
import { Choices } from "./dependencies.js";
import { Narrowing } from "./narrowing.js";
import type { Trials } from "./trials.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

export function preparePrimitives(types: mut<Types>): void {
    design();
}

export type Expectation = TypeId | null;

export class Unit implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly arrow: NodeId | null;
    readonly result: TypeId | null;

    constructor(declaration: DeclarationId, arrow: NodeId | null, result: TypeId | null) {
        design();
    }
}

export type Output = BodyResult | PassingMode;

export interface Bodies {
    arrow(context: mut<Context>, inputs: owned<TypedRows>, output: Output, reports: mut<Reports>): TypedBody | null;
}

export class Context {
    readonly bindings: borrow<Bindings, bindings>;
    headers: mut<Headers, headers>;
    readonly scope: ScopeId | null;
    flow: Narrowing;
    exits: Routes<Region, Subject>;
    choices: Choices;
    releases: Releases;
    readonly bodies: borrow<Bodies, bodies>;
    trials: mut<Trials, trials>;
    readonly declaration: DeclarationId;
    readonly arrow: NodeId | null;
    readonly result: TypeId | null;
    tried: boolean;
    asked: boolean;
    application: Environment | null;
    selection: NodeId | null;
    halves: NodeId | null;

    constructor(bindings: Bindings, headers: mut<Headers>, bodies: Bodies, trials: mut<Trials>, unit: Unit) {
        design();
    }

    /** [lld] The subject of a declared type in this lexical scope. Use observed for a place. */
    declared(type: TypeId): Subject {
        design();
    }

    // [lld] Use the expression's evaluated type and the scope recorded when
    // [lld] that occurrence was read. A later arm can have a different fact.
    observed(rows: TypedRows, id: ExpressionId): Subject {
        design();
    }

    finite(type: TypeId, numeric: boolean): boolean {
        design();
    }

    constant(id: DeclarationId): TypeId | null {
        design();
    }
}
