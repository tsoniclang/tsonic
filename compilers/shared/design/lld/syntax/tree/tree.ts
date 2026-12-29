/** [lld]
 * Data and work: Global traversal, spans, definitions and typed production lookup
 * Excludes: projecting a form for new consumers
 */

import { design } from "../../design.js";
import { Units } from "../../base/text/units.js";
import type { Activity } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, type int32, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Items } from "../../source/items.js";
import type { SourceText } from "../../platform/text.js";
import type { ModuleKey, UnitSource } from "../../source/project.js";
import type { Span } from "../../source/span.js";
import { type ParsedFile, SyntaxFile } from "../events/file.js";
import type { NameId, NodeId } from "../nodes/node.js";
import type { Identifier, Production } from "../nodes/production.js";

export function compareUnits(left: UnitSource, right: UnitSource): int32 {
    design();
}

export class Syntax {
    readonly modules: uint32;
    items: Items;

    constructor(sources: owned<List<ParsedFile>>, items: owned<Items>) {
        design();
    }

    append(this: mut<Syntax>, parsed: owned<ParsedFile>, home: uint32): void {
        design();
    }

    nextText(this: mut<Syntax>, home: uint32, text: SourceText): UnitSource {
        design();
    }

    computed(node: NodeId): boolean {
        design();
    }

    homeOf(node: NodeId): uint32 {
        design();
    }

    patternOf(node: NodeId): uint32 | null {
        design();
    }

    language(): uint32 | null {
        design();
    }

    formEnd(): uint32 {
        design();
    }

    moduleOf(file: uint32): uint32 {
        design();
    }

    withdraw(this: mut<Syntax>): void {
        design();
    }

    count(): uint32 {
        design();
    }
    nameCount(): uint32 {
        design();
    }
    fileCount(): uint32 {
        design();
    }
    file(position: owned<uint32>): borrow<SyntaxFile> {
        design();
    }
    unitOf(node: NodeId): uint32 {
        design();
    }
    fileOf(node: owned<NodeId>): borrow<SyntaxFile> {
        design();
    }

    belongsTo(position: uint32, owner: uint32): boolean {
        design();
    }

    containingDeclaration(position: uint32): uint32 | null {
        design();
    }

    // The class header ends after its last header child. Each member ends at its own subtree,
    // including when omitted private members leave gaps between definitions.
    definitionEnd(position: uint32): uint32 {
        design();
    }
    firstDefinition(file: uint32): uint32 {
        design();
    }
    definitionCount(): uint32 {
        design();
    }
    definition(position: uint32): NodeId {
        design();
    }

    admitPass(phase: Activity, reports: mut<Reports>): boolean {
        design();
    }

    offsets(): List<Units> {
        design();
    }

    inForce(form: uint32): uint32 {
        design();
    }

    outlined(node: owned<NodeId>): boolean {
        design();
    }

    find(key: ModuleKey): uint32 | null {
        design();
    }

    production(node: NodeId): Production {
        design();
    }

    span(node: NodeId): Span {
        design();
    }

    calleeSpan(call: NodeId): Span {
        design();
    }

    subtreeEnd(node: NodeId): uint32 {
        design();
    }

    childCount(node: NodeId): uint32 {
        design();
    }

    child(node: NodeId, position: uint32): NodeId {
        design();
    }

    nameId(node: NodeId, identifier: Identifier): NameId {
        design();
    }

    spelling(node: NodeId, identifier: Identifier): string {
        design();
    }
}
