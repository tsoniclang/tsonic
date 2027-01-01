// Read the same literal magnitudes as an ordinary expression. Named constants already have their evaluated values.
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { ScalarConstant, TextConstant } from "../../core/storage/constant.js";
import type { ModuleConstantKey } from "../../core/storage/key.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { issueATTR02, issueATTR03 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { spelling } from "../../names/declarations/declaration.js";
import { ConstantValue, type Family } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { ungroup } from "../../names/modules/resolution.js";
import { type owned, is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
import { MarkerFact, type AttributePlace } from "../../source/facts.js";
import type { Item } from "../../source/items.js";
import { Parameter, Routine } from "../../syntax/nodes/declaration.js";
import { Call, FieldValue, RecordLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Identifier, TextLiteral } from "../../syntax/nodes/production.js";
import {
    falseLiteral,
    Literal,
    primitiveBooleanType,
    primitiveStringType,
    Primitive,
    trueLiteral,
} from "../../syntax/tokens/leaves.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { domainAt, numericTypes } from "../../names/declarations/standard.js";
import { Kind, kindString, kindBoolean, numeric } from "../../types/domains/domains.js";
import { Literal as Magnitude, readLiteral } from "../../types/domains/literals.js";
import { encodeLiteral } from "../../types/domains/numbers.js";
import { Scalar } from "../../types/domains/value.js";
import { writtenNumber } from "../../typing/values/literals.js";
import { AttributeArgument } from "../rows/attributes.js";
import type { ProgramRows } from "../rows/program.js";

type Value = string | Scalar;

function argumentType(name: string): Kind | null {
    if (name === "string") {
        return kindString;
    }
    if (name === "boolean") {
        return kindBoolean;
    }
    for (let i: uint32 = 0; i < numericTypes; i += 1) {
        const domain = domainAt(i);
        if (domain.name() === name) {
            return new Kind(domain);
        }
    }
    return null;
}

function literal(syntax: Syntax, node: NodeId, kind: Kind): Scalar | null {
    const domain = numeric(kind);
    if (domain === null) {
        return null;
    }
    const written = writtenNumber(syntax, node);
    if (written === null) {
        return null;
    }
    const site = syntax.span(written.token);
    let value = new Magnitude(written.floating);
    if (!readLiteral(value, syntax.fileOf(written.token).parsed.unit().text(), site.start(), site.end())) {
        return null;
    }
    const bits = encodeLiteral(value, written.negative, domain);
    return bits === null ? null : Scalar.number(domain, bits);
}

function fieldKind(item: Item, name: string): Kind | null {
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const fact = item.at(i).fact;
        if (is<MarkerFact>(fact) && fact.key === "markerNamed" && fact.field === name) {
            return argumentType(fact.value);
        }
    }
    return null;
}

function parameterName(syntax: Syntax, parameter: NodeId): string | null {
    const input = syntax.production(parameter);
    if (!is<Parameter>(input) || input.annotation === null) {
        return null;
    }
    const node = input.annotation.of(parameter);
    const written = syntax.production(node);
    if (is<Identifier>(written)) {
        return spelling(syntax, node);
    }
    if (!is<Primitive>(written)) {
        return null;
    }
    if (written.same(primitiveBooleanType)) {
        return "boolean";
    }
    return written.same(primitiveStringType) ? "string" : null;
}

export class Match {
    readonly id: string;
    readonly repeatable: boolean;
    supplied: List<AttributeArgument>;
    cost: uint32;

    constructor(id: owned<string>, repeatable: boolean) {
        this.id = id;
        this.repeatable = repeatable;
        this.supplied = createList<AttributeArgument>();
        this.cost = 0;
    }

    add(this: mut<Match>, name: string, site: NodeId, value: Value): boolean {
        for (let i: uint32 = 0; name !== "" && i < rowCount(this.supplied); i += 1) {
            if (rowAt(this.supplied, i).name === name) {
                return false;
            }
        }
        appendRow(this.supplied, new AttributeArgument(name, value, new Origin(site, roleWritten)));
        return true;
    }
}

class Constructors {
    available: boolean;
    forms: TextPieces;

    constructor() {
        this.available = false;
        this.forms = createText();
    }
}

export class Arguments {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly rows: borrow<ProgramRows, rows>;
    private constants: PairIndex;

    constructor(bindings: Bindings, rows: ProgramRows) {
        this.bindings = bindings;
        this.rows = rows;
        this.constants = new PairIndex();
        for (let i: uint32 = 0; i < rows.moduleConstants.count(); i += 1) {
            const site = rows.moduleConstants.at(new Id<ModuleConstantKey>(i)).origin;
            this.constants.insert(site.node.position, 0, i);
        }
    }

    value(node: NodeId, kind: Kind): Value | null {
        const syntax = this.bindings.syntax();
        const site = ungroup(syntax, node);
        const data = syntax.production(site);
        if (is<TextLiteral>(data)) {
            return kind.same(kindString) ? data.text : null;
        }
        if (is<Literal>(data) && (data.same(trueLiteral) || data.same(falseLiteral))) {
            return kind.same(kindBoolean) ? Scalar.logical(data.same(trueLiteral)) : null;
        }
        const source = this.bindings.attributeValue(site);
        if (!is<ConstantValue>(source)) {
            return literal(syntax, site, kind);
        }
        const index = this.constants.lookup(this.bindings.definition(source.owner).position, 0);
        if (index === null) {
            return null;
        }
        const row = this.rows.moduleConstants.at(new Id<ModuleConstantKey>(index));
        const constant = this.rows.constants.at(row.value);
        if (is<TextConstant>(constant)) {
            return kind.same(kindString) ? constant.value : null;
        }
        if (is<ScalarConstant>(constant) && constant.value.kind.same(kind)) {
            return constant.value;
        }
        return null;
    }

    private named(item: Item, node: NodeId, answer: mut<Match>): boolean {
        const syntax = this.bindings.syntax();
        const data = syntax.production(node);
        if (!is<RecordLiteral>(data)) {
            return false;
        }
        for (let i: uint32 = 0; i < data.fields.count; i += 1) {
            const at = syntax.child(node, data.fields.first + i);
            const field = syntax.production(at);
            if (!is<FieldValue>(field) || !is<Identifier>(syntax.production(field.name.of(at)))) {
                return false;
            }
            const name = spelling(syntax, field.name.of(at));
            const kind = fieldKind(item, name);
            if (kind === null) {
                return false;
            }
            const site = field.value.of(at);
            const value = this.value(site, kind);
            if (value === null || !answer.add(name, site, value)) {
                return false;
            }
        }
        return true;
    }

    private one(item: Item, use: NodeId, owner: NodeId, repeatable: boolean): Match | null {
        const syntax = this.bindings.syntax();
        const signature = syntax.production(owner);
        if (!is<Routine>(signature)) {
            return null;
        }
        const params = signature.parameters.inputs;
        const call = syntax.production(use);
        let answer = new Match(item.id, repeatable);
        if (!is<Call>(call)) {
            return params.count === 0 ? move(answer) : null;
        }
        if (call.inputs.count < params.count || call.inputs.count > params.count + 1) {
            return null;
        }
        for (let i: uint32 = 0; i < params.count; i += 1) {
            const node = syntax.child(use, call.inputs.first + i);
            const name = parameterName(syntax, syntax.child(owner, params.first + i));
            const kind = name === null ? null : argumentType(name);
            if (kind === null) {
                return null;
            }
            const value = this.value(node, kind);
            if (value === null) {
                return null;
            }
            const written = writtenNumber(syntax, node);
            if (written !== null && !kind.same(new Kind(written.preferred()))) {
                answer.cost += 1;
            }
            answer.add("", node, value);
        }
        if (
            call.inputs.count !== params.count &&
            !this.named(item, syntax.child(use, call.inputs.first + params.count), answer)
        ) {
            return null;
        }
        return move(answer);
    }

    private candidate(use: NodeId, place: AttributePlace, id: DeclarationId, choices: mut<Constructors>): Match | null {
        const syntax = this.bindings.syntax();
        const definition = this.bindings.definition(id);
        const position = syntax.items.placed(definition.position);
        if (position === null) {
            return null;
        }
        const item = syntax.items.at(position);
        if (!item.marker()) {
            return null;
        }
        let repeatable = false;
        let allowed = false;
        for (let i: uint32 = 0; i < item.count(); i += 1) {
            const fact = item.at(i).fact;
            if (!is<MarkerFact>(fact)) {
                return null;
            }
            if (fact.place !== null && fact.place.same(place)) {
                allowed = true;
            }
            if (fact.key === "markerRepeatable") {
                repeatable = fact.value === "yes";
            }
        }
        if (!allowed) {
            return null;
        }
        if (!choices.available) {
            appendText(choices.forms, "Available attribute forms");
        }
        choices.available = true;
        describe(syntax, definition, choices.forms);
        return this.one(item, use, definition, repeatable);
    }

    choose(use: NodeId, place: AttributePlace, family: Family, reports: mut<Reports>): Match | null {
        const syntax = this.bindings.syntax();
        const site = syntax.span(use);
        let best: Match | null = null;
        let tie = false;
        let choices = new Constructors();
        for (let i: uint32 = 0; i < family.count(); i += 1) {
            const id = this.bindings.overload(family, i);
            if (!reports.admitWork(chargePublication, 1 + syntax.childCount(use), site)) {
                return null;
            }
            const match = this.candidate(use, place, id, choices);
            if (match === null) {
                continue;
            }
            if (best === null || match.cost < best.cost) {
                best = move(match);
                tie = false;
            } else if (best.cost === match.cost) {
                tie = true;
            }
        }
        if (best !== null && !tie) {
            return move(best);
        }
        if (!choices.available) {
            appendText(choices.forms, spelling(syntax, this.bindings.nameNode(family.first)));
            appendText(choices.forms, " is not an attribute for a ");
            appendText(choices.forms, place.name);
        }
        reports.report(
            Finding.hinted(choices.available ? issueATTR03 : issueATTR02, site, null, finishText(choices.forms)),
        );
        return null;
    }
}

function describe(syntax: Syntax, owner: NodeId, forms: mut<TextPieces>): void {
    const signature = syntax.production(owner);
    if (!is<Routine>(signature)) {
        return;
    }
    appendText(forms, " ");
    appendText(forms, spelling(syntax, signature.name.of(owner)));
    appendText(forms, "(");
    const inputs = signature.parameters.inputs;
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        if (i !== 0) {
            appendText(forms, ", ");
        }
        appendText(forms, parameterName(syntax, syntax.child(owner, inputs.first + i)) ?? "?");
    }
    appendText(forms, ")");
}
