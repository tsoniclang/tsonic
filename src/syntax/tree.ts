import { type Position } from "../source/position.js";
import { Id } from "../base/id.js";
import type { Activity } from "../diagnostics/charges.js";
import { type SyntaxForm, formArrow, formArrowParameter, formBlock, formCall, formCatch, formCatchParameter,
    formClass, formConst, formConstruct, formConstructor, formDecorator, formExpressionStatement,
    formExternalFunction, formFalseArgument, formField, formFinally, formFor, formForUpdate, formFunction,
    formFunctionType, formGroupedExpression, formIf, formImplements, formIntegerArgument, formInterface, formLet,
    formMethod, formModuleConstant, formModulePath, formNegativeArgument, formOperatorKey, formPrivate, formPublic,
    formReadonly, formReceiverParameter, formRequirement, formStatic, formStaticMethod, formStringLiteral,
    formTrueArgument, formTry, formTypeAlias, formTypeApplication, formTypeArguments, formTypeHead,
    formTypeParameters, formUninitializedLet, formUsing, formWhile } from "./forms.js";
import type { ExternalRules, ExternalSlot } from "../source/external.js";
import { type NameId, type NodeId, type NameDomain, type NodeDomain } from "../base/ids.js";
import { Location } from "../diagnostics/location.js";
import type { Reports } from "../diagnostics/reports.js";
import type { SourceIndex } from "../diagnostics/location.js";
import type { UnitSource } from "../source/project.js";
import type { SourceCursor } from "../source/cursor.js";
import { Span } from "../source/span.js";
import { is, move, Error, invalidRange, isUint32, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, swapRows, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { numericSyntax } from "./events.js";
import { type FunctionModifier, firstModifier, type TreeRows } from "./builder.js";

export class ParsedFile {
    readonly rows: TreeRows;
    private readonly cursor: SourceCursor;

    constructor(rows: owned<TreeRows>, cursor: owned<SourceCursor>) {
        if (cursor.position() !== rows.source.text().length) throw new Error("Unfinished syntax");
        this.rows = move(rows);
        this.cursor = move(cursor);
    }

    pathCount(): uint32 { return this.rows.paths.count(); }

    pathSpan(position: uint32): Span {
        const index = this.rows.paths.at(position);
        return new Span(this.unit().key(), this.rows.starts.at(index), this.rows.ends.at(index));
    }

    pathText(position: uint32): string {
        return rowAt(this.rows.strings, this.rows.payloads.at(this.rows.paths.at(position)));
    }

    unit(): borrow<UnitSource> { return this.rows.source; }
    count(): uint32 { return rowCount(this.rows.kinds); }
    complete(): boolean { return this.rows.complete; }
    location(span: Span): Location {
        return new Location(span, this.unit(), this.cursor.lineAt(span.start()));
    }

    lineAt(offset: uint32): uint32 | null {
        const point = this.cursor.lineAt(offset);
        return is<Position>(point) ? point.line : null;
    }
    columnAt(offset: uint32): uint32 | null { return this.cursor.columnAt(offset); }
}

export class SyntaxFile {
    readonly parsed: ParsedFile;
    readonly position: uint32;
    readonly start: uint32;
    readonly nameBase: uint32;

    constructor(parsed: owned<ParsedFile>, position: uint32, start: uint32, nameBase: uint32) {
        this.parsed = move(parsed);
        this.position = position;
        this.start = start;
        this.nameBase = nameBase;
    }

    root(): NodeId { return new Id<NodeDomain>(this.start); }
    end(): uint32 { return this.start + this.parsed.count(); }

    findName(text: string): NameId | null {
        const index = this.parsed.rows.words.lookup(text);
        return index === null ? null : new Id<NameDomain>(this.nameBase + index);
    }
}

export class Syntax implements SourceIndex {
    private files: List<SyntaxFile>;
    private units: Uint32Vector;
    private definitions: Uint32Vector;
    private ends: Uint32Vector;
    private parents: Uint32Vector;
    private readonly names: uint32;

    constructor(sources: owned<List<ParsedFile>>) {
        this.files = createList<SyntaxFile>();
        const count = rowCount(sources);
        if (count === 0) throw new Error("Missing project roots");
        let nodes: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const file = rowAt(sources, position);
            if (position !== 0 && rowAt(sources, position - 1).unit().key().compare(file.unit().key()) >= 0) {
                throw new Error("Unordered project sources");
            }
            nodes += file.count();
        }
        for (let left: uint32 = 0; left < count - 1 - left; left += 1) swapRows(sources, left, count - 1 - left);
        this.units = new Uint32Vector(nodes);
        this.units.reserve(nodes);
        this.definitions = new Uint32Vector(nodes);
        this.parents = new Uint32Vector(nodes);
        this.ends = new Uint32Vector(nodes);
        let names: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const start = this.units.count();
            appendRow(this.files, new SyntaxFile(popRow(sources), position, start, names));
            const file: borrow<ParsedFile> = rowAt(this.files, position).parsed;
            names += file.rows.words.count();
            for (let index: uint32 = 0; index < file.count(); index += 1) this.units.append(position);
        }
        this.names = names;
        for (let position: uint32 = 0; position < count; position += 1) {
            const start = rowAt(this.files, position).start;
            const file: borrow<ParsedFile> = rowAt(this.files, position).parsed;
            const rows: borrow<Uint32Vector> = file.rows.items;
            for (let index: uint32 = 0; index < rows.count(); index += 1) {
                const local = rows.at(index);
                const form = rowAt(file.rows.kinds, local);
                if (!form.moduleDeclaration()) continue;
                const owner = this.definitions.count();
                this.definitions.append(start + local);
                this.parents.append(0);
                const end = start + (index + 1 === rows.count() ? file.count() : rows.at(index + 1));
                if (form.same(formClass) || form.same(formInterface)) {
                    const root = new Id<NodeDomain>(start + local);
                    for (let slot: uint32 = 0; slot < this.childCount(root); slot += 1) {
                        const member = this.child(root, slot);
                        const kind = this.kind(member);
                        if (!kind.memberDeclaration()) continue;
                        this.ends.append(member.position);
                        this.definitions.append(member.position);
                        this.parents.append(owner + 1);
                    }
                }
                this.ends.append(end);
            }
        }
    }

    count(): uint32 { return this.units.count(); }
    nameCount(): uint32 { return this.names; }
    fileCount(): uint32 { return rowCount(this.files); }
    file(position: owned<uint32>): borrow<SyntaxFile> { return rowAt(this.files, position); }
    fileOf(node: owned<NodeId>): borrow<SyntaxFile> { return rowAt(this.files, this.units.at(node.position)); }

    external(slot: owned<ExternalSlot>): borrow<ExternalRules> {
        return this.fileOf(slot.definition).parsed.unit().external(slot.position);
    }

    belongsTo(position: uint32, owner: uint32): boolean {
        const parent = this.containingDeclaration(position);
        return parent !== null && parent === owner;
    }

    containingDeclaration(position: uint32): uint32 | null {
        const parent = this.parents.at(position);
        return parent === 0 ? null : parent - 1;
    }

    definitionEnd(position: uint32): uint32 { return this.ends.at(position); }
    definitionCount(): uint32 { return this.definitions.count(); }
    definition(position: uint32): NodeId { return new Id<NodeDomain>(this.definitions.at(position)); }

    admitPass(phase: Activity, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < this.fileCount(); position += 1) {
            const file = this.file(position);
            if (!reports.admitWork(phase, file.parsed.count(), this.span(file.root()))) return false;
        }
        return true;
    }

    location(span: Span): Location {
        const key = span.key();
        let start: uint32 = 0;
        let limit = this.fileCount();
        while (start < limit) {
            const width = limit - start;
            const middle = start + (width - width % 2) / 2;
            const file: borrow<ParsedFile> = this.file(middle).parsed;
            const order = file.unit().key().compare(key);
            if (order === 0) return file.location(span);
            if (order < 0) start = middle + 1;
            else limit = middle;
        }
        throw new Error("Unreached source");
    }

    kind(node: NodeId): SyntaxForm {
        const file = this.fileOf(node);
        return rowAt(file.parsed.rows.kinds, node.position - file.start);
    }

    span(node: NodeId): Span {
        const file = this.fileOf(node);
        const rows: borrow<TreeRows> = file.parsed.rows;
        const index = node.position - file.start;
        return new Span(rows.source.key(), rows.starts.at(index), rows.ends.at(index));
    }

    literalOnly(node: NodeId): boolean {
        if (!numericSyntax(this.kind(node))) return false;
        const file = this.fileOf(node);
        return file.parsed.rows.payloads.at(node.position - file.start) === 1;
    }

    staticLiteral(site: NodeId): boolean {
        const form = this.kind(site);
        return form.same(formIntegerArgument) || form.same(formNegativeArgument) || form.same(formTrueArgument) || form.same(formFalseArgument);
    }

    typeArguments(call: NodeId): NodeId | null {
        if (!this.kind(call).same(formCall) || this.childCount(call) < 2) return null;
        const second = this.child(call, 1);
        return this.kind(second).same(formTypeArguments) ? second : null;
    }

    firstArgument(call: NodeId): uint32 {
        if (this.kind(call).same(formConstruct)) return 1;
        if (this.kind(call).same(formCall)) return this.typeArguments(call) === null ? 1 : 2;
        return 0;
    }
    argumentCount(call: NodeId): uint32 { return this.childCount(call) - this.firstArgument(call); }
    argument(call: NodeId, slot: uint32): NodeId { return this.child(call, this.firstArgument(call) + slot); }

    ungroup(site: NodeId): NodeId {
        let node = site;
        while (this.kind(node).same(formGroupedExpression)) node = this.child(node, 0);
        return node;
    }

    childCount(node: NodeId): uint32 {
        const file = this.fileOf(node);
        const rows: borrow<TreeRows> = file.parsed.rows;
        const index = node.position - file.start;
        if (index === 0) return rows.items.count();
        const start = rows.childStarts.at(index);
        const after = index + 1;
        const end = after === rowCount(rows.kinds) ? rows.children.count() : rows.childStarts.at(after);
        return end - start;
    }

    child(node: NodeId, position: uint32): NodeId {
        const file = this.fileOf(node);
        const rows: borrow<TreeRows> = file.parsed.rows;
        const index = node.position - file.start;
        if (index === 0) return new Id<NodeDomain>(file.start + rows.items.at(position));
        if (!isUint32(position) || position >= this.childCount(node)) invalidRange("Invalid child position");
        return new Id<NodeDomain>(file.start + rows.children.at(rows.childStarts.at(index) + position));
    }

    localType(node: NodeId): NodeId | null {
        const kind = this.kind(node);
        if (kind.same(formUsing) || kind.same(formCatchParameter)) return null;
        if (kind.same(formArrowParameter)) return this.childCount(node) === 2 ? this.child(node, 1) : null;
        if (!kind.same(formModuleConstant) && !kind.same(formUninitializedLet) && !kind.same(formLet)
            && !kind.same(formConst)) throw new Error("Expected local binding");
        return kind.same(formUninitializedLet) || this.childCount(node) === 3 ? this.child(node, 1) : null;
    }

    constantValue(definition: NodeId): NodeId {
        if (!this.kind(definition).same(formModuleConstant)) throw new Error("Not a module constant");
        return this.child(definition, this.childCount(definition) - 1);
    }

    loopBody(loop: NodeId): NodeId {
        return this.child(loop, this.childCount(loop) - 1);
    }

    loopInitializer(loop: NodeId): NodeId | null {
        if (!this.kind(loop).same(formFor) || this.childCount(loop) === 1) return null;
        const first = this.child(loop, 0);
        const form = this.kind(first);
        return form.same(formLet) || form.same(formConst) || form.same(formUninitializedLet) || form.same(formExpressionStatement) ? first : null;
    }

    loopTest(loop: NodeId): NodeId | null {
        const position: uint32 = this.loopInitializer(loop) === null ? 0 : 1;
        if (position + 1 >= this.childCount(loop)) return null;
        const test = this.child(loop, position);
        return this.kind(test).same(formForUpdate) ? null : test;
    }

    loopStep(loop: NodeId): NodeId | null {
        if (!this.kind(loop).same(formFor) || this.childCount(loop) === 1) return null;
        const last = this.child(loop, this.childCount(loop) - 2);
        return this.kind(last).same(formForUpdate) ? last : null;
    }

    subtreeEnd(node: NodeId): uint32 {
        const kind = this.kind(node);
        if (kind.same(formArrow) || kind.same(formBlock) || kind.same(formIf) || kind.same(formWhile) || kind.same(formFor)
            || kind.same(formTry) || kind.same(formCatch) || kind.same(formFinally)) {
            const file = this.fileOf(node);
            return node.position + file.parsed.rows.payloads.at(node.position - file.start);
        }
        let last = node;
        while (this.childCount(last) !== 0) last = this.child(last, this.childCount(last) - 1);
        return last.position + 1;
    }

    decorator(definition: NodeId): NodeId | null {
        const form = this.kind(definition);
        if (!form.same(formClass) && !form.same(formMethod)) return null;
        const first = this.child(definition, 0);
        return this.kind(first).same(formDecorator) ? first : null;
    }

    namePosition(definition: NodeId): uint32 {
        const first = this.kind(this.child(definition, 0));
        if (first.same(formDecorator)) {
            const next = this.kind(this.child(definition, 1));
            return next.same(formPrivate) || next.same(formPublic) ? 2 : 1;
        }
        if (first.same(formPrivate) || first.same(formPublic)) {
            const next = this.kind(this.child(definition, 1));
            return next.same(formReadonly) || next.same(formStatic) ? 2 : 1;
        }
        return first.same(formStatic) || first.same(formReadonly) ? 1 : 0;
    }

    operatorKey(definition: NodeId): NodeId | null {
        if (!this.kind(definition).same(formStaticMethod)) return null;
        const key = this.child(definition, this.namePosition(definition));
        return this.kind(key).same(formOperatorKey) ? key : null;
    }

    definitionName(definition: NodeId): NodeId {
        const site = this.child(definition, this.namePosition(definition));
        return this.kind(site).same(formOperatorKey) ? this.child(site, 1) : site;
    }

    restricted(definition: NodeId): boolean {
        return this.kind(this.child(definition, this.decorator(definition) === null ? 0 : 1)).same(formPrivate);
    }

    readonlyField(field: NodeId): boolean {
        if (!this.kind(field).same(formField)) throw new Error("Expected a field");
        const slot = this.namePosition(field);
        return slot > 0 && this.kind(this.child(field, slot - 1)).same(formReadonly);
    }

    fieldType(field: NodeId): NodeId {
        if (!this.kind(field).same(formField)) throw new Error("Expected a field");
        return this.child(field, this.childCount(field) - 1);
    }

    typeParameters(definition: NodeId): NodeId | null {
        const index = this.namePosition(definition) + 1;
        if (index >= this.childCount(definition)) return null;
        const list = this.child(definition, index);
        return this.kind(list).same(formTypeParameters) ? list : null;
    }

    private afterTypeParameters(definition: NodeId): uint32 {
        const first = this.namePosition(definition) + 1;
        return first < this.childCount(definition) && this.kind(this.child(definition, first)).same(formTypeParameters)
            ? first + 1 : first;
    }

    implementations(definition: NodeId): NodeId | null {
        if (!this.kind(definition).same(formClass)) return null;
        const next = this.afterTypeParameters(definition);
        if (next >= this.childCount(definition)) return null;
        const item = this.child(definition, next);
        return this.kind(item).same(formImplements) ? item : null;
    }

    constraintHead(constraint: NodeId): NodeId {
        const head = this.kind(constraint).same(formTypeApplication) ? this.child(constraint, 0) : constraint;
        if (!this.kind(head).same(formTypeHead)) throw new Error("Expected a constraint");
        return head;
    }

    typeParameterCount(definition: NodeId): uint32 {
        const list = this.typeParameters(definition);
        return list === null ? 0 : this.childCount(list);
    }

    aliasTarget(definition: NodeId): NodeId {
        if (!this.kind(definition).same(formTypeAlias)) throw new Error("Expected alias");
        return this.child(definition, this.childCount(definition) - 1);
    }

    isTemplate(position: uint32): boolean {
        const definition = this.definition(position);
        if (this.typeParameterCount(definition) !== 0) return true;
        const parent = this.containingDeclaration(position);
        if (parent === null) return false;
        return !this.kind(definition).same(formStaticMethod) && this.typeParameterCount(this.definition(parent)) !== 0;
    }

    receiver(definition: NodeId): NodeId | null {
        if (!this.kind(definition).same(formMethod) && !this.kind(definition).same(formRequirement)) return null;
        const index = this.afterTypeParameters(definition);
        const node = this.child(definition, index);
        return this.kind(node).same(formReceiverParameter) ? node : null;
    }

    arrowBody(node: NodeId): NodeId {
        if (!this.kind(node).same(formArrow)) throw new Error("Expected arrow");
        return this.child(node, this.childCount(node) - 1);
    }

    arrowResult(node: NodeId): NodeId | null {
        if (!this.kind(node).same(formArrow)) throw new Error("Expected arrow");
        const count = this.childCount(node);
        if (count === 1) return null;
        const candidate = this.child(node, count - 2);
        return this.kind(candidate).same(formArrowParameter) ? null : candidate;
    }

    private firstInput(definition: NodeId): uint32 {
        const kind = this.kind(definition);
        if (kind.same(formFunctionType) || kind.same(formArrow)) return 0;
        if (kind.same(formConstructor)) return this.namePosition(definition) + 1;
        if (!kind.callable()) throw new Error("Expected callable");
        const first = this.afterTypeParameters(definition);
        return this.receiver(definition) === null ? first : first + 1;
    }

    private outputPosition(definition: NodeId): uint32 {
        const kind = this.kind(definition);
        if (kind.same(formArrow)) {
            const tail: uint32 = this.arrowResult(definition) === null ? 1 : 2;
            return this.childCount(definition) - tail;
        }
        if (kind.same(formFunctionType) || kind.same(formConstructor) || kind.same(formExternalFunction)
            || kind.same(formRequirement)) return this.childCount(definition) - 1;
        if (!kind.same(formFunction) && !kind.same(formMethod) && !kind.same(formStaticMethod)) throw new Error("Expected callable");
        return this.childCount(definition) - 2;
    }

    parameterCount(definition: NodeId): uint32 {
        return this.outputPosition(definition) - this.firstInput(definition);
    }

    parameter(definition: NodeId, position: uint32): NodeId {
        const first = this.firstInput(definition);
        if (!isUint32(position) || position >= this.outputPosition(definition) - first) invalidRange("Invalid parameter");
        return this.child(definition, first + position);
    }

    result(definition: NodeId): NodeId {
        if (this.kind(definition).same(formArrow) || this.kind(definition).same(formConstructor)) throw new Error("Expected declared result");
        return this.child(definition, this.outputPosition(definition));
    }

    body(definition: NodeId): NodeId {
        const kind = this.kind(definition);
        if (!kind.same(formFunction) && !kind.same(formConstructor) && !kind.same(formMethod) && !kind.same(formStaticMethod)) {
            throw new Error("Expected function");
        }
        return this.child(definition, this.childCount(definition) - 1);
    }

    tryBody(site: NodeId): NodeId {
        if (!this.kind(site).same(formTry)) throw new Error("Expected protected statement");
        return this.child(site, 0);
    }

    catchClause(site: NodeId): NodeId | null {
        if (!this.kind(site).same(formTry)) throw new Error("Expected protected statement");
        const clause = this.child(site, 1);
        return this.kind(clause).same(formCatch) ? clause : null;
    }

    catchBody(site: NodeId): NodeId | null {
        const clause = this.catchClause(site);
        return clause === null ? null : this.child(clause, this.childCount(clause) - 1);
    }

    catchParameter(site: NodeId): NodeId | null {
        const clause = this.catchClause(site);
        return clause === null || this.childCount(clause) === 1 ? null : this.child(clause, 0);
    }

    finallyBody(site: NodeId): NodeId | null {
        if (!this.kind(site).same(formTry)) throw new Error("Expected protected statement");
        const clause = this.child(site, this.childCount(site) - 1);
        return this.kind(clause).same(formFinally) ? this.child(clause, 0) : null;
    }

    functionModifier(definition: NodeId): FunctionModifier | null {
        if (!this.kind(definition).same(formFunction)) return null;
        const file = this.fileOf(definition);
        const payload = file.parsed.rows.payloads.at(definition.position - file.start);
        return payload < firstModifier ? null : rowAt(file.parsed.rows.modifiers, payload - firstModifier);
    }

    isGenerator(definition: NodeId): boolean {
        const modifier = this.functionModifier(definition);
        return modifier !== null && modifier.generator;
    }

    isAsync(definition: NodeId): boolean {
        const modifier = this.functionModifier(definition);
        return modifier !== null && !modifier.generator;
    }

    isExported(node: NodeId): boolean {
        const form = this.kind(node);
        if (form.memberDeclaration()) return false;
        if (!form.moduleDeclaration()) throw new Error("Expected declaration");
        const file = this.fileOf(node);
        const payload = file.parsed.rows.payloads.at(node.position - file.start);
        return payload < firstModifier ? payload === 1 : rowAt(file.parsed.rows.modifiers, payload - firstModifier).exported;
    }

    stringValue(node: NodeId): string {
        if (!this.kind(node).same(formStringLiteral) && !this.kind(node).same(formModulePath)) throw new Error("Expected string literal");
        const file = this.fileOf(node);
        const rows: borrow<TreeRows> = file.parsed.rows;
        return rowAt(rows.strings, rows.payloads.at(node.position - file.start));
    }

    nameId(node: NodeId): NameId {
        if (!this.kind(node).name()) throw new Error("Expected name");
        const file = this.fileOf(node);
        return new Id<NameDomain>(file.nameBase + file.parsed.rows.payloads.at(node.position - file.start));
    }

    spelling(node: NodeId): string {
        const file = this.fileOf(node);
        return file.parsed.rows.words.key(this.nameId(node).position - file.nameBase);
    }
}
