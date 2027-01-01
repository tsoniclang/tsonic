/** [lld]
 * Data and work: Local, assignment, branch, `switch`, loop, protection, handler, exit and block edges
 * Excludes: control-flow facts
 */

import { design } from "../../design.js";
import { AssignmentOperator, LocalBinding, EvaluationRole } from "../tokens/operation-roles.js";
import type { owned, ImplicitlyCopyable } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";

export class Block implements ImplicitlyCopyable {
    readonly statements: Siblings;

    constructor(statements: Siblings) {
        design();
    }
}

export class Branch implements ImplicitlyCopyable {
    readonly test: Child;
    readonly consequent: Child;
    readonly alternative: Child | null;

    constructor(test: Child, consequent: Child, alternative: Child | null) {
        design();
    }
}

export class WhileLoop implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly test: Child;
    readonly body: Child;

    constructor(test: Child, body: Child, label: owned<string | null>) {
        design();
    }
}

export class DoLoop implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly body: Child;
    readonly test: Child;

    constructor(body: Child, test: Child, label: owned<string | null>) {
        design();
    }
}

export class ForLoop implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly initializer: Child | null;
    readonly test: Child | null;
    readonly update: Child | null;
    readonly body: Child;

    constructor(
        initializer: Child | null,
        test: Child | null,
        update: Child | null,
        body: Child,
        label: owned<string | null>,
    ) {
        design();
    }
}

export class ForEach implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly item: Child;
    readonly source: Child;
    readonly body: Child;
    readonly waits: boolean;

    constructor(item: Child, source: Child, body: Child, waits: boolean, label: owned<string | null>) {
        design();
    }
}

export class Protected implements ImplicitlyCopyable {
    readonly body: Child;
    readonly handler: Child | null;
    readonly finalizer: Child | null;

    constructor(body: Child, handler: Child | null, finalizer: Child | null) {
        design();
    }
}

export class Handler implements ImplicitlyCopyable {
    readonly parameter: Child | null;
    readonly body: Child;

    constructor(parameter: Child | null, body: Child) {
        design();
    }
}

export class Finalizer implements ImplicitlyCopyable {
    readonly body: Child;

    constructor(body: Child) {
        design();
    }
}

export class Return implements ImplicitlyCopyable {
    readonly value: Child | null;

    constructor(value: Child | null) {
        design();
    }
}

export class Evaluation implements ImplicitlyCopyable {
    readonly role: EvaluationRole;
    readonly expression: Child;

    constructor(role: EvaluationRole, expression: Child) {
        design();
    }
}

export class Assignment implements ImplicitlyCopyable {
    readonly operator: AssignmentOperator;
    readonly target: Child;
    readonly value: Child;

    constructor(operator: AssignmentOperator, target: Child, value: Child) {
        design();
    }
}

export class Local implements ImplicitlyCopyable {
    readonly role: LocalBinding;
    readonly name: Child;
    readonly annotation: Child | null;
    readonly value: Child;

    constructor(role: LocalBinding, name: Child, annotation: Child | null, value: Child) {
        design();
    }
}

export class Uninitialized implements ImplicitlyCopyable {
    readonly name: Child;
    readonly annotation: Child;

    constructor(name: Child, annotation: Child) {
        design();
    }
}

export class CaseTest implements ImplicitlyCopyable {
    readonly shape: boolean;
    readonly type: Child;

    constructor(shape: boolean, type: Child) {
        design();
    }
}

export class Clause implements ImplicitlyCopyable {
    readonly labels: Siblings;
    readonly body: Child;

    constructor(labels: Siblings, body: Child) {
        design();
    }
}

export class Switch implements ImplicitlyCopyable {
    readonly value: Child;
    readonly clauses: Siblings;

    constructor(value: Child, clauses: Siblings) {
        design();
    }
}

export type Statement =
    | Block
    | Branch
    | WhileLoop
    | DoLoop
    | ForLoop
    | ForEach
    | Protected
    | Handler
    | Finalizer
    | Return
    | Evaluation
    | Assignment
    | Local
    | Uninitialized
    | CaseTest
    | Clause
    | Switch;
