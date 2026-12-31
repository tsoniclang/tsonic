/** [lld]
 * Expose the binder's resolved import groups to publication in collection order.
 * Keep the resolved declaration for each authored body beside its native reference.
 * Data and work: `bindProject`, immutable queries over the finished tables, pairing resolved types by export then
 *   local name for form comparison and AST order. For binds, follow aliases to the definition. Look up the
 *   native export under the public name of its placed description, or the declaration spelling without one.
 * Excludes: modifying a declaration in a later stage
 */

import { design } from "../../design.js";
import type { SlashBinding } from "../bindings/ambient.js";
import type { Item } from "../../source/items.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import type { NameId, Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import type { SlotOperator } from "../../syntax/tokens/operators.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { CaptureUse } from "../declarations/captures.js";
import type { Closure } from "../bindings/closure.js";
import type { CoreDeclaration } from "../declarations/core.js";
import { type Declaration, type DeclarationId } from "../declarations/declaration.js";
import { type ImportedName, Links } from "../modules/links.js";
import { Declarations, type OperatorGroup } from "../bindings/members.js";
import { Resolution } from "../modules/resolution.js";
import {
    Family,
    type InputSource,
    type StaticInput,
    type GraphNames,
    type TypeBinding,
    type TypeTarget,
    type ValueBinding,
} from "../declarations/symbol.js";
import type { SourceText } from "../../platform/text.js";
import type { UnitSource } from "../../source/project.js";

export class Bindings {
    constructor(syntax: owned<Syntax>, declared: owned<Declarations>, rows: owned<Resolution>, symbols: owned<Links>) {
        design();
    }

    counterpart(form: DeclarationId): DeclarationId | null {
        design();
    }

    orderingName(id: DeclarationId): NodeId {
        design();
    }

    associated(id: DeclarationId): DeclarationId | null {
        design();
    }
    memberAt(site: NodeId): DeclarationId | null {
        design();
    }
    memberSite(node: NodeId): NodeId | null {
        design();
    }
    // [lld] Field suffix after the bound constant, in source order.
    memberPath(node: NodeId): string {
        design();
    }

    memberUses(): borrow<IdList<Node>> {
        design();
    }
    hasAssociated(): boolean {
        design();
    }
    associate(this: mut<Bindings>, reports: mut<Reports>): boolean {
        design();
    }

    append(
        this: mut<Bindings>,
        file: owned<ParsedFile>,
        home: uint32,
        binders: NodeList,
        reports: mut<Reports>,
    ): DeclarationId {
        design();
    }

    knows(file: uint32, label: string): boolean {
        design();
    }

    isAst(value: ValueBinding | null): boolean {
        design();
    }

    nextText(this: mut<Bindings>, home: uint32, text: SourceText): UnitSource {
        design();
    }

    attach(this: mut<Bindings>, id: DeclarationId, item: owned<Item>, reference: NodeId | null): boolean {
        design();
    }

    hasReferences(): boolean {
        design();
    }
    /** [lld]
     * The spelling on the described item, before local renaming. Use the
     * declaration name when the definition has no description.
     */
    publishedName(id: DeclarationId): string {
        design();
    }
    importCount(): uint32 {
        design();
    }
    importAt(position: uint32): ImportedName {
        design();
    }

    importedValue(site: NodeId): ValueBinding | null {
        design();
    }
    bindBody(this: mut<Bindings>, id: DeclarationId, site: NodeId, device: boolean): boolean {
        design();
    }

    pairedBody(id: DeclarationId, device: boolean): DeclarationId | null {
        design();
    }

    nativeReference(id: DeclarationId): NodeId | null {
        design();
    }

    bindNative(this: mut<Bindings>, id: DeclarationId, position: uint32): void {
        design();
    }

    boundNative(id: DeclarationId): uint32 | null {
        design();
    }

    provide(this: mut<Bindings>, id: DeclarationId, source: DeclarationId): void {
        design();
    }

    provider(id: DeclarationId): DeclarationId | null {
        design();
    }

    syntax(): borrow<Syntax> {
        design();
    }
    slash(site: NodeId): SlashBinding | null {
        design();
    }
    slashCount(): uint32 {
        design();
    }
    slashAt(position: uint32): SlashBinding {
        design();
    }
    captureCount(arrow: NodeId): uint32 {
        design();
    }
    capture(arrow: NodeId, index: uint32): CaptureUse {
        design();
    }

    attributeValue(site: NodeId): ValueBinding | null {
        design();
    }

    cloneReceiver(member: NodeId): boolean {
        design();
    }

    receiverBinding(member: NodeId): Family | null {
        design();
    }

    family(name: NameId): Family | null {
        design();
    }

    overload(family: Family, position: uint32): DeclarationId {
        design();
    }

    overloadPosition(id: DeclarationId): uint32 {
        design();
    }

    exportedValue(name: NameId): ValueBinding | null {
        design();
    }

    exportsFunction(id: DeclarationId): boolean {
        design();
    }

    visible(id: DeclarationId): boolean {
        design();
    }

    graphNode(this: mut<Bindings>, id: DeclarationId): void {
        design();
    }
    belongsToGraph(id: DeclarationId): boolean {
        design();
    }
    graph(): GraphNames | null {
        design();
    }

    typeReference(): DeclarationId {
        design();
    }

    exportedType(name: NameId): TypeTarget | null {
        design();
    }

    localType(name: NameId): TypeTarget | null {
        design();
    }
    importedType(name: NameId): NodeId | null {
        design();
    }
    exportSite(name: NameId): NodeId | null {
        design();
    }
    exportValueSite(name: NameId): NodeId | null {
        design();
    }
    count(): uint32 {
        design();
    }

    declarationAt(position: uint32): DeclarationId {
        design();
    }

    declaration(id: DeclarationId): Declaration {
        design();
    }
    definition(id: DeclarationId): NodeId {
        design();
    }
    nameNode(id: DeclarationId): NodeId {
        design();
    }
    extent(id: DeclarationId): uint32 {
        design();
    }
    parent(id: DeclarationId): DeclarationId | null {
        design();
    }

    whole(id: DeclarationId): DeclarationId {
        design();
    }

    isPattern(id: DeclarationId): boolean {
        design();
    }
    fieldCount(owner: DeclarationId): uint32 {
        design();
    }
    fieldAt(owner: DeclarationId, slot: uint32): DeclarationId {
        design();
    }
    fieldPosition(owner: DeclarationId, field: DeclarationId): uint32 {
        design();
    }

    initializer(owner: DeclarationId): DeclarationId | null {
        design();
    }

    siblings(id: DeclarationId): Family {
        design();
    }

    openSiblings(id: DeclarationId): Family | null {
        design();
    }
    instanceMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        design();
    }

    staticMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        design();
    }

    ownerOf(node: NodeId): DeclarationId | null {
        design();
    }
    hole(site: NodeId): boolean {
        design();
    }

    wildcardOwner(site: NodeId): NodeId | null {
        design();
    }
    staticBound(binder: NodeId): NodeId | null {
        design();
    }
    inputLocal(site: NodeId): boolean {
        design();
    }
    inputCaller(site: NodeId): NodeId | null {
        design();
    }
    hasInputCandidates(): boolean {
        design();
    }
    beforeExtent(end: uint32): uint32 | null {
        design();
    }
    selectedConstant(site: NodeId): DeclarationId | null {
        design();
    }

    computedExtent(site: NodeId): boolean {
        design();
    }
    checkInput(site: NodeId): boolean {
        design();
    }

    extentArgument(site: NodeId): boolean {
        design();
    }
    staticInput(site: NodeId): StaticInput | null {
        design();
    }
    inputSource(site: NodeId): InputSource | null {
        design();
    }
    originTerm(site: NodeId): boolean {
        design();
    }

    originParameter(signature: NodeId, name: NodeId): uint32 | null {
        design();
    }

    /** [lld] The direct ast<F> annotation on a single immutable binding, resolved by its language declaration. */
    quotedConstant(node: NodeId): boolean {
        design();
    }
    quoted(parameter: NodeId): boolean {
        design();
    }
    quotesNothing(): boolean {
        design();
    }
    quotedCount(id: DeclarationId): uint32 {
        design();
    }

    writtenSlot(id: DeclarationId, position: uint32): uint32 {
        design();
    }

    signedSlot(id: DeclarationId, slot: uint32): uint32 | null {
        design();
    }

    quotedSlot(id: DeclarationId, position: uint32): uint32 {
        design();
    }

    restSlot(id: DeclarationId): uint32 | null {
        design();
    }

    inputNode(node: NodeId, position: uint32): NodeId {
        design();
    }

    typeCount(id: DeclarationId): uint32 {
        design();
    }

    template(definition: NodeId): boolean {
        design();
    }

    quotedClass(): DeclarationId | null {
        design();
    }

    ofLanguage(id: DeclarationId): boolean {
        design();
    }

    typeTarget(node: NodeId): TypeTarget | null {
        design();
    }
    hasType(site: NodeId): boolean {
        design();
    }
    sourceType(site: NodeId): TypeBinding | null {
        design();
    }

    coreType(site: NodeId): CoreDeclaration | null {
        design();
    }

    operatorMethod(id: DeclarationId): OperatorGroup | null {
        design();
    }
    operatorFamily(owner: DeclarationId, operator: SlotOperator): Family | null {
        design();
    }

    hasReferenceDecorator(id: DeclarationId): boolean {
        design();
    }

    hasFinishDecorator(id: DeclarationId): boolean {
        design();
    }

    hasDropDecorator(id: DeclarationId): boolean {
        design();
    }

    decorator(id: DeclarationId): CoreDeclaration | null {
        design();
    }

    makes(): boolean {
        design();
    }
    hasSlash(id: DeclarationId): boolean {
        design();
    }
    hasRequests(id: DeclarationId): boolean {
        design();
    }
    callTarget(call: NodeId): ValueBinding | null {
        design();
    }

    named(node: NodeId): boolean {
        design();
    }

    reads(node: NodeId): boolean {
        design();
    }

    pointed(node: NodeId): boolean {
        design();
    }

    value(node: NodeId): ValueBinding | null {
        design();
    }

    requireValue(node: NodeId, reports: mut<Reports>): ValueBinding | null {
        design();
    }

    expressionValue(owner: DeclarationId, node: NodeId): ValueBinding | null {
        design();
    }
}

export function bindProject(
    syntax: owned<Syntax>,
    closure: mut<Closure>,
    reports: mut<Reports>,
): Bindings | Syntax | null {
    design();
}
