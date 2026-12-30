import { scalarChoices } from "../../types/formation/scalar-choices.js";
import type { Environment } from "../../types/rows/environments.js";
import { subjectOf, type ScopeId, type Subject } from "../../types/formation/bounds.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type Region } from "../../flow/regions.js";
import { Routes } from "../../flow/routes.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Releases } from "../../signatures/relations/releases.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    kindChar,
    kindAbsence,
    kindBoolean,
    kindFloat16,
    kindBFloat16,
    kindFloat32,
    kindFloat64,
    kindInt8,
    kindInt16,
    kindInt32,
    kindInt64,
    kindInt128,
    kindNever,
    kindString,
    kindUInt8,
    kindUInt16,
    kindUInt32,
    kindUInt64,
    kindUInt128,
    kindVoid,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { ExpressionId } from "../rows/expressions.js";
import type { BodyResult, TypedBody, TypedRows } from "../rows/body.js";
import { Choices } from "./dependencies.js";
import { Narrowing } from "./narrowing.js";
import type { Trials } from "./trials.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

// Literal defaults and conversion targets need not occur in a written signature.
export function preparePrimitives(types: mut<Types>): void {
    types.primitive(kindBoolean);
    types.primitive(kindChar);
    types.primitive(kindString);
    types.primitive(kindInt8);
    types.primitive(kindInt16);
    types.primitive(kindInt32);
    types.primitive(kindInt64);
    types.primitive(kindInt128);
    types.primitive(kindUInt8);
    types.primitive(kindUInt16);
    types.primitive(kindUInt32);
    types.primitive(kindUInt64);
    types.primitive(kindUInt128);
    types.primitive(kindFloat16);
    types.primitive(kindBFloat16);
    types.primitive(kindFloat32);
    types.primitive(kindFloat64);
    types.primitive(kindAbsence);
    types.primitive(kindVoid);
    types.primitive(kindNever);
}

export type Expectation = TypeId | null;

// A function, or an arrow inside it. `result` is what a return gives, or null if the body says it.
export class Unit implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly arrow: NodeId | null;
    readonly result: TypeId | null;

    constructor(declaration: DeclarationId, arrow: NodeId | null, result: TypeId | null) {
        this.declaration = declaration;
        this.arrow = arrow;
        this.result = result;
    }
}

// What a body has to give. With an access alone, the body says the type.
export type Output = BodyResult | PassingMode;

// The expression walk meets arrows. Their bodies contain statements, which are checked above it.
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
    // In the trial of an arrow. The answers of requests are not used there.
    tried: boolean;
    // For a question by itself, which reads the locals of its function as answers.
    asked: boolean;
    application: Environment | null;
    selection: NodeId | null;
    // The call that can be a split, because names stand opposite to it.
    halves: NodeId | null;

    constructor(bindings: Bindings, headers: mut<Headers>, bodies: Bodies, trials: mut<Trials>, unit: Unit) {
        this.trials = trials;
        this.scope = headers.scopeAt(bindings, unit.arrow ?? bindings.definition(unit.declaration));
        this.bindings = bindings;
        this.headers = headers;
        this.flow = new Narrowing();
        this.exits = new Routes<Region, Subject>();
        this.choices = new Choices();
        this.releases = new Releases();
        this.bodies = bodies;
        this.declaration = unit.declaration;
        this.arrow = unit.arrow;
        this.result = unit.result;
        this.tried = false;
        this.asked = false;
        this.application = null;
        this.selection = null;
        this.halves = null;
    }

    declared(type: TypeId): Subject {
        return subjectOf(this.scope, type);
    }

    observed(rows: TypedRows, id: ExpressionId): Subject {
        return subjectOf(rows.places.scope(id) ?? this.scope, rows.expressions.at(id).type);
    }

    finite(type: TypeId, numeric: boolean): boolean {
        const set = scalarChoices(this.headers.types(), this.declared(type));
        return set !== null && (!numeric || set.numeric());
    }

    constant(id: DeclarationId): TypeId | null {
        const term = this.headers.term(id);
        if (term === null || this.application === null || this.bindings.associated(id) === null) {
            return term;
        }
        return this.headers.types().calculations.answer(term);
    }
}
