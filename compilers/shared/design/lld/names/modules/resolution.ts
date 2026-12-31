/** [lld]
 * Data and work: The answers of the resolver for each occurrence, and the expression inside its parentheses
 * Excludes: finding them
 * When a required call uses a type operand, resolve the graph vocabulary
 * as for ast at its declaration. Use one visible schema throughout the
 * query. Do not require the applying module to import the graph names.
 * A scalar-only check requires no description schema.
 */

import { design } from "../../design.js";
import { GraphNames, type ValueBinding, NamespaceValue, type TypeTarget } from "../declarations/symbol.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { type mut, type uint32, type borrow } from "../../platform/core.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { Captures } from "../declarations/captures.js";
import { CoreDeclaration } from "../declarations/core.js";
import { type Declaration, type DeclarationId } from "../declarations/declaration.js";
import { Inputs } from "../bindings/inputs.js";
import { Operators, type Declarations } from "../bindings/members.js";
import { QuotedInputs } from "../bindings/quoted.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Links } from "./links.js";
import { LexicalNames } from "../bindings/locals.js";

export function ungroup(syntax: Syntax, site: NodeId): NodeId {
    design();
}

export function variableName(syntax: Syntax, node: NodeId): boolean {
    design();
}

export class Resolution {
    owners: Table<Node, DeclarationId | null>;
    inputs: Inputs;
    quoted: QuotedInputs;
    values: Table<Node, ValueBinding | null>;
    pointed: PairIndex;
    required: PairIndex;
    captures: Captures;
    operators: Operators;
    decorators: Table<Declaration, CoreDeclaration | null>;
    language: NodeId | null;
    graph: GraphNames | null;
    missingGraph: boolean;
    makes: boolean;

    constructor(syntax: Syntax) {
        design();
    }

    dependencies(this: mut<Resolution>, syntax: Syntax, first: uint32): void {
        design();
    }

    callTarget(syntax: Syntax, call: NodeId): ValueBinding | null {
        design();
    }

    behind(this: mut<Resolution>, site: NodeId, value: ValueBinding | null): void {
        design();
    }

    named(syntax: Syntax, site: NodeId): boolean {
        design();
    }
}

export class VisibleNames {
    readonly syntax: borrow<Syntax, syntax>;
    readonly links: borrow<Links, links>;
    declared: mut<Declarations, declared>;
    rows: mut<Resolution, rows>;
    reports: mut<Reports, reports>;
    locals: LexicalNames;

    constructor(
        syntax: Syntax,
        declared: mut<Declarations>,
        links: Links,
        rows: mut<Resolution>,
        reports: mut<Reports>,
    ) {
        design();
    }

    moduleValue(site: NodeId): ValueBinding | null {
        design();
    }

    operator(this: mut<VisibleNames>, method: DeclarationId, site: NodeId): boolean {
        design();
    }

    decorator(this: mut<VisibleNames>, owner: DeclarationId, site: NodeId): boolean {
        design();
    }

    spaceOf(owner: DeclarationId, node: NodeId): NamespaceValue | null {
        design();
    }

    behindModule(owner: DeclarationId, node: NodeId): boolean {
        design();
    }

    typeMeaning(owner: DeclarationId, site: NodeId): TypeTarget | null {
        design();
    }

    /** [lld]
     * Resolve the graph vocabulary in the module in force. A displaced header
     * contributes the checked quotation for comparison. It has no separate
     * reader and its body-only imports are not followed.
     */
    quote(this: mut<VisibleNames>, site: NodeId): void {
        design();
    }

    value(owner: DeclarationId, site: NodeId): ValueBinding | null {
        design();
    }

    /** [lld] Give a description operand the same visible graph and ast family as an explicit call. */
    description(this: mut<VisibleNames>, site: NodeId): void {
        design();
    }

    asks(this: mut<VisibleNames>, owner: DeclarationId, site: NodeId, value: CoreDeclaration): void {
        design();
    }

    constructing(owner: DeclarationId, site: NodeId): ValueBinding | null {
        design();
    }

    receiverFamily(this: mut<VisibleNames>, owner: DeclarationId, site: NodeId, name: NodeId): void {
        design();
    }
}
