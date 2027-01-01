import { AssignmentOperator, LocalBinding, EvaluationRole } from "../tokens/operation-roles.js";
import type { owned, ImplicitlyCopyable } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";

export class Block implements ImplicitlyCopyable {
    readonly statements: Siblings;

    constructor(statements: Siblings) {
        this.statements = statements;
    }
}

export class Branch implements ImplicitlyCopyable {
    readonly test: Child;
    readonly consequent: Child;
    readonly alternative: Child | null;

    constructor(test: Child, consequent: Child, alternative: Child | null) {
        this.test = test;
        this.consequent = consequent;
        this.alternative = alternative;
    }
}

export class WhileLoop implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly test: Child;
    readonly body: Child;

    constructor(test: Child, body: Child, label: owned<string | null>) {
        this.label = label;
        this.test = test;
        this.body = body;
    }
}

export class DoLoop implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly body: Child;
    readonly test: Child;

    constructor(body: Child, test: Child, label: owned<string | null>) {
        this.label = label;
        this.body = body;
        this.test = test;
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
        this.label = label;
        this.initializer = initializer;
        this.test = test;
        this.update = update;
        this.body = body;
    }
}

// `for (const item of source) body`. The item is a parameter with a role of its own.
export class ForEach implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly item: Child;
    readonly source: Child;
    readonly body: Child;
    // Whether `await` stands after `for`.
    readonly waits: boolean;

    constructor(item: Child, source: Child, body: Child, waits: boolean, label: owned<string | null>) {
        this.label = label;
        this.item = item;
        this.source = source;
        this.body = body;
        this.waits = waits;
    }
}

export class Protected implements ImplicitlyCopyable {
    readonly body: Child;
    readonly handler: Child | null;
    readonly finalizer: Child | null;

    constructor(body: Child, handler: Child | null, finalizer: Child | null) {
        this.body = body;
        this.handler = handler;
        this.finalizer = finalizer;
    }
}

export class Handler implements ImplicitlyCopyable {
    readonly parameter: Child | null;
    readonly body: Child;

    constructor(parameter: Child | null, body: Child) {
        this.parameter = parameter;
        this.body = body;
    }
}

export class Finalizer implements ImplicitlyCopyable {
    readonly body: Child;

    constructor(body: Child) {
        this.body = body;
    }
}

export class Return implements ImplicitlyCopyable {
    readonly value: Child | null;

    constructor(value: Child | null) {
        this.value = value;
    }
}

export class Evaluation implements ImplicitlyCopyable {
    readonly role: EvaluationRole;
    readonly expression: Child;

    constructor(role: EvaluationRole, expression: Child) {
        this.role = role;
        this.expression = expression;
    }
}

export class Assignment implements ImplicitlyCopyable {
    readonly operator: AssignmentOperator;
    // A place, or the parts of a value.
    readonly target: Child;
    readonly value: Child;

    constructor(operator: AssignmentOperator, target: Child, value: Child) {
        this.operator = operator;
        this.target = target;
        this.value = value;
    }
}

export class Local implements ImplicitlyCopyable {
    readonly role: LocalBinding;
    // A name, or the parts of a value.
    readonly name: Child;
    readonly annotation: Child | null;
    readonly value: Child;

    constructor(role: LocalBinding, name: Child, annotation: Child | null, value: Child) {
        this.role = role;
        this.name = name;
        this.annotation = annotation;
        this.value = value;
    }
}

export class Uninitialized implements ImplicitlyCopyable {
    readonly name: Child;
    readonly annotation: Child;

    constructor(name: Child, annotation: Child) {
        this.name = name;
        this.annotation = annotation;
    }
}

// `case is<T>:`, or `case has<{ name: T }>:` with `shape`.
export class CaseTest implements ImplicitlyCopyable {
    readonly shape: boolean;
    readonly type: Child;

    constructor(shape: boolean, type: Child) {
        this.shape = shape;
        this.type = type;
    }
}

// The cases in a row that have one body. The body is a block without braces.
export class Clause implements ImplicitlyCopyable {
    readonly labels: Siblings;
    readonly body: Child;

    constructor(labels: Siblings, body: Child) {
        this.labels = labels;
        this.body = body;
    }
}

export class Switch implements ImplicitlyCopyable {
    readonly value: Child;
    readonly clauses: Siblings;

    constructor(value: Child, clauses: Siblings) {
        this.value = value;
        this.clauses = clauses;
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
