import { type borrow, is, move, Error, type mut, type uint32 } from "../../platform/core.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { TypeApplication, TypeSequence, GroupedType, UnionType, FunctionType } from "../../syntax/nodes/type-syntax.js";
import { type Primitive, typeNameRole, primitiveNeverType, primitiveSelfType } from "../../syntax/tokens/leaves.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { Arrow } from "../../syntax/nodes/expression.js";
import { contractInterface, sequenceRecord } from "../../syntax/tokens/declaration-roles.js";
import {
    Contract as Aggregate,
    ComputedFunction,
    Constructor,
    Routine,
    Field,
} from "../../syntax/nodes/declaration.js";
import { type TypeId, type ParameterList, type PassingMode } from "../../types/rows/type-rows.js";
import {
    Provider,
    type LoanPath,
    mutableMode,
    readMode,
    valueMode,
    type ResultMode,
    ResultBinding,
    type ResultBindingId,
} from "../../types/rows/origins.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { issueORIGIN01 } from "../../diagnostics/codes.js";
import {
    kindUnsafeCell,
    kindChar,
    kindBoolean,
    kindCallable,
    kindInterface,
    kindNominal,
    kindRecord,
    kindString,
    kindUnion,
    insideAt,
    numeric,
} from "../../types/domains/domains.js";
import { type NodeList } from "../../syntax/nodes/node.js";
import { moduleReceiver } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { declaredField, declaredStep, namedStep, type StepId } from "../../types/domains/steps.js";
import { expandOrigins, inputDepth, InputPlace } from "../../types/relations/origin-projection.js";
import { loanPaths } from "./origin-paths.js";
import { type DeclarationId, definitionName, spelling } from "../../names/declarations/declaration.js";
import { type NodeId, type Node } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";

export function conventionRoot(syntax: Syntax, annotation: NodeId): NodeId {
    let root = annotation;
    while (is<GroupedType>(syntax.production(root))) {
        root = syntax.child(root, 0);
    }
    return root;
}

class Convention {
    readonly mode: ResultMode;
    readonly provider: boolean;

    constructor(mode: ResultMode, provider: boolean) {
        this.mode = mode;
        this.provider = provider;
    }
}

export class LoanPositions {
    private positions: PairIndex;
    private conventions: List<Convention>;

    constructor() {
        this.positions = new PairIndex();
        this.conventions = createList<Convention>();
    }

    authorize(this: mut<LoanPositions>, bindings: Bindings, annotation: NodeId, result: boolean): void {
        const syntax = bindings.syntax();
        const application = conventionRoot(syntax, annotation);
        if (!is<TypeApplication>(syntax.production(application))) {
            return;
        }
        const role = bindings.coreType(syntax.child(application, 0));
        if (role === null) {
            return;
        }
        const mode = role.isMutableAccess() ? mutableMode : role.isBorrowAccess() ? readMode : valueMode;
        if (mode.value() && (!result || !role.isOriginContract())) {
            return;
        }
        const next = rowCount(this.conventions);
        const index = this.positions.insert(application.position, 0, next);
        if (index === null) {
            appendRow(this.conventions, new Convention(mode, result));
        }
        if (!application.same(annotation)) {
            this.positions.insert(annotation.position, 0, index ?? next);
        }
    }

    permits(syntax: Syntax, application: NodeId): boolean {
        const index = this.positions.lookup(application.position, 0);
        if (index === null) {
            return false;
        }
        const convention = rowAt(this.conventions, index);
        const count = syntax.childCount(application);
        return (count === 2 && !convention.mode.value()) || (count === 3 && convention.provider);
    }

    // Validate even a field whose type has no loan positions. There may
    // be no path to visit when the constructor chooses its sources.
    validSources(syntax: Syntax, annotation: NodeId, reports: mut<Reports>): boolean {
        const term = written(syntax, this, annotation);
        if (term === null) {
            return true;
        }
        const end = syntax.subtreeEnd(term);
        if (!reports.admitWork(chargeHeaders, end - term.position, syntax.span(term))) {
            return false;
        }
        for (let i = term.position; i < end; i += 1) {
            const leaf = new Id<Node>(i);
            const data = syntax.production(leaf);
            if (!is<Primitive>(data) || !data.same(primitiveNeverType)) {
                continue;
            }
            if (leaf.same(term) && this.access(annotation).value()) {
                return true;
            }
            invalid(syntax, leaf, "Use never alone as the source of a value. A loan must have a source.", reports);
            return false;
        }
        return true;
    }

    access(annotation: NodeId): ResultMode {
        const index = this.positions.lookup(annotation.position, 0);
        return index === null ? valueMode : rowAt(this.conventions, index).mode;
    }
}

const several =
    "It can come from more than one input. Write origins<T, a | b>, or borrow<T, a> and mut<T, a>, with the names of the inputs that it comes from.";
const noInput =
    "No input is borrowed, so there is nothing that it could come from. Use a value instead of a borrow, or borrow an input.";
const unusable = "Name an input that is borrowed or that can hold a borrow, and name it once.";
const nothingHeld = "This type holds nothing that is borrowed. Leave the origins out.";
const noField = "Name a field that can hold a borrow, and name it once.";

function invalid(syntax: Syntax, site: NodeId, advice: string, reports: mut<Reports>): null {
    reports.report(Finding.hinted(issueORIGIN01, syntax.span(site), null, advice));
    return null;
}

// The step with this name in the class or the record of another step.
function beside(bindings: Bindings, types: Types, step: StepId, name: NodeId): StepId | null {
    const names = types.stepNames(step);
    if (names !== null) {
        const position = types.setPosition(names, spelling(bindings.syntax(), name));
        return position === null ? null : namedStep(names, position);
    }
    const field = declaredField(step);
    const owner = field === null ? null : bindings.parent(field);
    if (owner === null) {
        throw new Error("Missing origin field owner");
    }
    const found = bindings.instanceMember(owner, name);
    return found === null || !is<Field>(bindings.syntax().production(bindings.definition(found)))
        ? null
        : declaredStep(found);
}

class OriginMaps {
    private matched: PairIndex;
    private terms: PairIndex;
    private maps: PairIndex;
    private entries: NodeList;

    constructor() {
        this.matched = new PairIndex();
        this.terms = new PairIndex();
        this.maps = new PairIndex();
        this.entries = new IdList<Node>();
    }

    // The entry of the map for this step, which is a field of a class or a name of a record.
    select(
        this: mut<OriginMaps>,
        bindings: Bindings,
        types: Types,
        term: NodeId,
        step: StepId,
        reports: mut<Reports>,
    ): NodeId | null {
        const syntax = bindings.syntax();
        if (this.maps.insert(term.position, 0, 0) === null) {
            const count = syntax.childCount(term);
            if (!reports.admitWork(chargeHeaders, count, syntax.span(term))) {
                return null;
            }
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const entry = syntax.child(term, slot);
                const name = syntax.child(entry, 0);
                const found = beside(bindings, types, step, name);
                if (found === null || this.terms.insert(term.position, found.position, entry.position) !== null) {
                    return invalid(syntax, name, noField, reports);
                }
                this.entries.append(entry);
            }
        }
        const entry = this.terms.lookup(term.position, step.position);
        if (entry === null) {
            return null;
        }
        this.matched.insert(entry, 0, 0);
        return conventionRoot(syntax, syntax.child(new Id<Node>(entry), 1));
    }

    complete(syntax: Syntax, reports: mut<Reports>): boolean {
        if (this.entries.count() === this.matched.count()) {
            return true;
        }
        for (let index: uint32 = 0; index < this.entries.count(); index += 1) {
            const entry = this.entries.at(index);
            if (this.matched.lookup(entry.position, 0) === null) {
                invalid(syntax, syntax.child(entry, 0), noField, reports);
                return false;
            }
        }
        return true;
    }
}

function possible(bindings: Bindings, types: Types, input: TypeId, site: NodeId, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    const kind = types.kind(input);
    if (kind.same(kindCallable) || kind.same(kindInterface) || types.arbitrary(input)) {
        return true;
    }
    if (!kind.same(kindNominal) && insideAt(kind) === null && !kind.same(kindUnion) && !kind.same(kindRecord)) {
        return false;
    }
    const paths = expandOrigins(types, input, true, reports, syntax.span(site));
    if (paths !== null) {
        return rowCount(paths) !== 0;
    }
    if (reports.stopped() || syntax.childCount(site) < 2) {
        return true;
    }
    const annotation = syntax.child(site, 1);
    const leaves = loanPaths(bindings, annotation, null, types.layouts, reports);
    return leaves !== null && rowCount(leaves) > 0;
}

function eligible(
    receiver: PassingMode | null,
    parameters: ParameterList,
    slot: uint32,
    access: ResultMode,
    transferable: PairIndex,
): boolean {
    if (transferable.lookup(slot, 0) !== null) {
        return true;
    }
    const mode = slot === 0 ? receiver : parameters.access(slot - 1);
    return mode !== null && (mode.mutable() || (mode.read() && !access.mutable()));
}

export class CallableOrigins {
    readonly signature: NodeId;
    readonly owner: DeclarationId | null;
    readonly receiver: PassingMode | null;
    readonly parameters: borrow<ParameterList, parameters>;
    readonly result: TypeId;

    constructor(
        signature: NodeId,
        owner: DeclarationId | null,
        receiver: PassingMode | null,
        parameters: ParameterList,
        result: TypeId,
    ) {
        this.signature = signature;
        this.owner = owner;
        this.receiver = receiver;
        this.parameters = parameters;
        this.result = result;
    }

    annotation(syntax: Syntax): NodeId {
        const signature = this.signature;
        const kind = syntax.production(signature);
        let annotation: NodeId | null = null;
        if (is<Constructor>(kind)) {
            annotation = signature;
        }
        if (is<Arrow>(kind)) {
            annotation = kind.annotation === null ? signature : kind.annotation.of(signature);
        }
        if (is<ComputedFunction>(kind)) {
            annotation = kind.annotation === null ? signature : kind.annotation.of(signature);
        }
        if (is<Routine>(kind)) {
            annotation = kind.result === null ? definitionName(syntax, signature) : kind.result.of(signature);
        }
        if (is<FunctionType>(kind)) {
            annotation = kind.result.of(signature);
        }
        if (annotation === null) {
            throw new Error("Missing declared result");
        }
        return annotation;
    }

    carried(bindings: Bindings, types: Types, reports: mut<Reports>): PairIndex | null {
        const syntax = bindings.syntax();
        const signature = this.signature;
        const annotation = this.annotation(syntax);
        const receiver = this.receiver;
        const owner = this.owner;
        const parameters: borrow<ParameterList> = this.parameters;
        let transferable = new PairIndex();
        const count = parameters.types().count();
        if (!reports.admitWork(chargeHeaders, count, syntax.span(annotation))) {
            return null;
        }
        if (receiver !== null && receiver.owned() && owner !== null) {
            const fields = loanPaths(bindings, signature, owner, types.layouts, reports);
            if (fields === null) {
                return null;
            }
            if (rowCount(fields) !== 0) {
                transferable.insert(0, 0, 0);
            }
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            // The only mutable result through a read of this carrier comes from raw access.
            // The body still has to establish that loan at the declared origin.
            if (parameters.access(slot).read() && types.kind(parameters.types().at(slot)).same(kindUnsafeCell)) {
                transferable.insert(slot + 1, 0, 0);
            }
            if (
                parameters.access(slot).owned() &&
                possible(bindings, types, parameters.types().at(slot), bindings.inputNode(signature, slot), reports)
            ) {
                transferable.insert(slot + 1, 0, 0);
            }
            if (reports.stopped()) {
                return null;
            }
        }
        return move(transferable);
    }
}

class Providers {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly types: borrow<Types, types>;
    private readonly callable: borrow<CallableOrigins, callable>;
    private readonly transferable: borrow<PairIndex, transferable>;

    constructor(bindings: Bindings, types: Types, callable: CallableOrigins, transferable: PairIndex) {
        this.bindings = bindings;
        this.types = types;
        this.callable = callable;
        this.transferable = transferable;
    }

    // An input with this name, or null. The names on the fields count for every constructor of the class that has such an input.
    private absent(leaf: NodeId): boolean {
        const bindings: borrow<Bindings> = this.bindings;
        const signature = this.callable.signature;
        const owner = this.callable.owner;
        if (owner === null || !is<Constructor>(bindings.syntax().production(signature))) {
            return false;
        }
        const any = bindings.initializer(owner);
        if (any === null) {
            throw new Error("Missing constructor");
        }
        const family = bindings.siblings(any);
        // The first one reports a name that no constructor has.
        if (!bindings.definition(family.first).same(signature)) {
            return true;
        }
        for (let slot: uint32 = 1; slot < family.count(); slot += 1) {
            if (bindings.originParameter(bindings.definition(bindings.overload(family, slot)), leaf) !== null) {
                return true;
            }
        }
        return false;
    }

    // A receiver can lend only a loan it held on entry. Constructor
    // fields describe the result, so their sources name inputs alone.
    private stored(site: NodeId, reports: mut<Reports>): StepId | null {
        const bindings: borrow<Bindings> = this.bindings;
        const owner = this.callable.owner;
        if (
            owner === null ||
            this.callable.receiver === null ||
            is<Constructor>(bindings.syntax().production(this.callable.signature))
        ) {
            return null;
        }
        const field = bindings.instanceMember(owner, site);
        if (field === null) {
            return null;
        }
        const stored = declaredStep(field);
        const count = this.types.layouts.pathCount(owner) ?? 0;
        if (!reports.admitWork(chargeHeaders, count, bindings.syntax().span(site))) {
            return null;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const input = this.types.layouts.path(owner, i);
            if (input.fields.count() !== 0 && input.fields.at(0).same(stored) && input.access.read()) {
                return stored;
            }
        }
        return null;
    }

    choose(
        annotation: NodeId,
        path: LoanPath,
        term: NodeId | null,
        origins: mut<ResultBinding>,
        reports: mut<Reports>,
    ): boolean {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        const signature = this.callable.signature;
        const receiver = this.callable.receiver;
        const parameters: borrow<ParameterList> = this.callable.parameters;
        const transferable: borrow<PairIndex> = this.transferable;
        const count = parameters.types().count();
        if (!reports.admitWork(chargeHeaders, count + 1, syntax.span(annotation))) {
            return false;
        }
        let chosen = new PairIndex();
        const first = origins.count();
        if (term !== null) {
            const end = syntax.subtreeEnd(term);
            if (!reports.admitWork(chargeHeaders, end - term.position, syntax.span(term))) {
                return false;
            }
            for (let position = term.position; position < end; position += 1) {
                const leaf = new Id<Node>(position);
                const kind = syntax.production(leaf);
                if (is<GroupedType | UnionType>(kind)) {
                    continue;
                }
                const self = is<Primitive>(kind) && kind.same(primitiveSelfType);
                const parameter: uint32 | null =
                    self && moduleReceiver(syntax, signature)
                        ? 0
                        : is<Identifier>(kind) && kind.role.same(typeNameRole)
                          ? bindings.originParameter(signature, leaf)
                          : null;
                if (is<Identifier>(kind) && kind.role.same(typeNameRole)) {
                    const stored = this.stored(leaf, reports);
                    if (reports.stopped()) {
                        return false;
                    }
                    if (stored !== null) {
                        if (parameter !== null) {
                            invalid(
                                syntax,
                                leaf,
                                "This name selects both an input and a loan field. Rename the input.",
                                reports,
                            );
                            return false;
                        }
                        if (path.access.mutable() || chosen.insert(stored.position, 1, position) !== null) {
                            invalid(syntax, leaf, unusable, reports);
                            return false;
                        }
                        if (!reports.admitWork(chargeHeaders, path.fields.count(), syntax.span(leaf))) {
                            return false;
                        }
                        origins.append(
                            first,
                            path.fields,
                            new Provider(null, true, null, stored),
                            path.access,
                            path.shape,
                        );
                        continue;
                    }
                    if (parameter === null && this.absent(leaf)) {
                        continue;
                    }
                }
                const slot: uint32 = parameter === null ? 0 : parameter + 1;
                if (
                    (!self && parameter === null) ||
                    !eligible(receiver, parameters, slot, path.access, transferable) ||
                    chosen.insert(slot, 0, position) !== null
                ) {
                    invalid(syntax, leaf, unusable, reports);
                    return false;
                }
            }
        }
        const named = chosen.count() !== 0;
        const added = this.fill(syntax.span(annotation), path, named ? chosen : null, origins, reports);
        if (added === null) {
            return false;
        }
        if (named && origins.count() !== first) {
            return true;
        }
        if (!named && added === 0 && path.access.value()) {
            return true;
        }
        if (added !== 0 && (named || added === 1)) {
            return true;
        }
        return this.advise(annotation, path, added, reports);
    }

    private advise(annotation: NodeId, path: LoanPath, added: uint32, reports: mut<Reports>): boolean {
        const syntax = this.bindings.syntax();
        const signature = this.callable.signature;
        const related = is<Constructor>(syntax.production(signature))
            ? syntax.span(definitionName(syntax, signature))
            : null;
        let advice = several;
        if (added === 0) {
            advice = noInput;
        } else if (this.canKeep(path)) {
            let hint = createText();
            appendText(hint, several);
            appendText(hint, " If it keeps the value, take the input as owned<T>.");
            advice = finishText(hint);
        }
        reports.report(Finding.hinted(issueORIGIN01, syntax.span(annotation), related, advice));
        return false;
    }

    // A known loan held by value belongs to a function or an interface, also inside a result.
    private canKeep(path: LoanPath): boolean {
        if (!path.access.value() || !path.shape.common()) {
            return false;
        }
        const receiver = this.callable.receiver;
        if (receiver !== null && receiver.read()) {
            return true;
        }
        const parameters: borrow<ParameterList> = this.callable.parameters;
        for (let slot: uint32 = 0; slot < parameters.types().count(); slot += 1) {
            if (parameters.access(slot).read()) {
                return true;
            }
        }
        return false;
    }

    // Whether an input is a number, a truth value or a text that is only read.
    private plain(slot: uint32): boolean {
        if (slot === 0 || !this.callable.parameters.access(slot - 1).read()) {
            return false;
        }
        const kind = this.types.kind(this.callable.parameters.types().at(slot - 1));
        return kind.same(kindString) || kind.same(kindBoolean) || kind.same(kindChar) || numeric(kind) !== null;
    }

    // Such inputs count if no other one can be the origin.
    private plainCounts(path: LoanPath): boolean {
        for (let slot: uint32 = 0; slot <= this.callable.parameters.types().count(); slot += 1) {
            if (
                !this.plain(slot) &&
                eligible(this.callable.receiver, this.callable.parameters, slot, path.access, this.transferable)
            ) {
                return false;
            }
        }
        return true;
    }

    // Adds the inputs that a loan at this path can come from: the chosen ones, or all that are possible. Gives their number.
    fill(
        site: Span,
        path: LoanPath,
        chosen: PairIndex | null,
        origins: mut<ResultBinding>,
        reports: mut<Reports>,
    ): uint32 | null {
        const types: borrow<Types> = this.types;
        const signature = this.callable.signature;
        const receiver = this.callable.receiver;
        const owner = this.callable.owner;
        const parameters: borrow<ParameterList> = this.callable.parameters;
        const transferable: borrow<PairIndex> = this.transferable;
        const syntax = this.bindings.syntax();
        const form = syntax.production(signature);
        const result = is<Constructor>(form) ? null : this.callable.result;
        let checked = is<Arrow | ComputedFunction>(form) || (is<Routine>(form) && form.body !== null);
        if (!checked && owner !== null && is<Routine>(form) && !syntax.fileOf(signature).parsed.unit().described()) {
            const parent = syntax.production(this.bindings.definition(owner));
            checked = is<Aggregate>(parent) && parent.role.same(contractInterface);
        }
        const supplied = checked && path.shape.subtree();
        const first = origins.count();
        const counts = chosen !== null || this.plainCounts(path);
        for (let slot: uint32 = 0; slot <= parameters.types().count(); slot += 1) {
            if (!counts && this.plain(slot)) {
                continue;
            }
            if (
                chosen === null
                    ? eligible(receiver, parameters, slot, path.access, transferable)
                    : chosen.lookup(slot, 0) !== null
            ) {
                // A type parameter supplies the whole part. A loan of the
                // input itself cannot be introduced inside an unknown value.
                const carried = supplied || transferable.lookup(slot, 0) !== null;
                if (carried && !reports.admitWork(chargeHeaders, path.fields.count(), site)) {
                    return null;
                }
                const place = new InputPlace(owner, slot === 0 ? null : parameters.types().at(slot - 1), result);
                const depth = carried ? inputDepth(types, place, path.fields, path.shape) : null;
                const width = path.fields.count();
                if (width !== 0) {
                    if (first === origins.count() && !reports.admitWork(chargeHeaders, width, site)) {
                        return null;
                    }
                    if (!reports.admitWork(chargeHeaders, width, site)) {
                        return null;
                    }
                }
                const source = new Provider(slot === 0 ? null : slot - 1, carried, depth, null);
                origins.append(first, path.fields, source, path.access, path.shape);
            }
        }
        return origins.count() - first;
    }
}

function written(syntax: Syntax, positions: LoanPositions, annotation: NodeId): NodeId | null {
    const application = conventionRoot(syntax, annotation);
    return positions.permits(syntax, application) && syntax.childCount(application) === 3
        ? conventionRoot(syntax, syntax.child(application, 2))
        : null;
}

function emptySource(syntax: Syntax, term: NodeId): boolean {
    const value = syntax.production(conventionRoot(syntax, term));
    return is<Primitive>(value) && value.same(primitiveNeverType);
}

// Read the written source before any type union is simplified. In particular,
// the syntax of a | never is not the syntax of the empty source.
export function noSource(bindings: Bindings, annotation: NodeId): boolean {
    const syntax = bindings.syntax();
    const root = conventionRoot(syntax, annotation);
    if (!is<TypeApplication>(syntax.production(root)) || syntax.childCount(root) !== 3) {
        return false;
    }
    const role = bindings.coreType(syntax.child(root, 0));
    return role !== null && role.isOriginContract() && emptySource(syntax, syntax.child(root, 2));
}

export function resultWithoutSource(bindings: Bindings, definition: NodeId): boolean {
    const routine = bindings.syntax().production(definition);
    return is<Routine>(routine) && routine.result !== null && noSource(bindings, routine.result.of(definition));
}

// The result can have this input as its origin, or a loan that the input carries.
export function returnsInput(types: Types, signature: TypeId, position: uint32 | null): boolean {
    const binding = types.resultBinding(signature);
    for (let index: uint32 = 0; index < binding.count(); index += 1) {
        const parameter = binding.at(index).parameter;
        if (position === null ? parameter === null : parameter !== null && parameter === position) {
            return true;
        }
    }
    return false;
}

export function resultBinding(
    bindings: Bindings,
    types: mut<Types>,
    positions: LoanPositions,
    callable: CallableOrigins,
    reports: mut<Reports>,
): ResultBindingId | null {
    const syntax = bindings.syntax();
    const constructing = is<Constructor>(syntax.production(callable.signature));
    const annotation = callable.annotation(syntax);
    const access = constructing ? valueMode : positions.access(annotation);
    const term = constructing ? null : written(syntax, positions, annotation);
    if (term !== null) {
        if (!positions.validSources(syntax, annotation, reports)) {
            return null;
        }
        if (emptySource(syntax, term)) {
            return types.ownedBinding();
        }
    }
    const form = types.kind(callable.result);
    if (
        access.value() &&
        !constructing &&
        !form.same(kindCallable) &&
        !form.same(kindUnion) &&
        !types.arbitrary(callable.result) &&
        !form.same(kindInterface) &&
        !form.same(kindNominal) &&
        !form.same(kindRecord) &&
        insideAt(form) === null
    ) {
        return term === null ? types.ownedBinding() : invalid(syntax, annotation, nothingHeld, reports);
    }
    // A formed value has its own positions. A constructor, a direct loan or a field still waiting for its type needs the declaration.
    let paths =
        !constructing && access.value()
            ? expandOrigins(types, callable.result, true, reports, syntax.span(annotation))
            : null;
    if (reports.stopped()) {
        return null;
    }
    if (paths === null) {
        paths = loanPaths(bindings, annotation, constructing ? callable.owner : null, types.layouts, reports);
    }
    if (paths === null) {
        return null;
    }
    if (rowCount(paths) === 0) {
        return term === null ? types.ownedBinding() : invalid(syntax, annotation, nothingHeld, reports);
    }
    const transferable = callable.carried(bindings, types, reports);
    if (transferable === null) {
        return null;
    }
    const providers = new Providers(bindings, types, callable, transferable);
    let maps = new OriginMaps();
    let origins = new ResultBinding(access);
    for (let index: uint32 = 0; index < rowCount(paths); index += 1) {
        const path = rowAt(paths, index);
        let source = annotation;
        if (constructing) {
            const first = declaredField(path.fields.at(0));
            if (first === null) {
                throw new Error("A constructor writes fields of its class");
            }
            const field = bindings.definition(first);
            const data = syntax.production(field);
            if (!is<Field>(data)) {
                throw new Error("Missing stored origin");
            }
            source = data.annotation.of(field);
        }
        let selected = constructing ? written(syntax, positions, source) : term;
        if (selected !== null && emptySource(syntax, selected)) {
            continue;
        }
        const start: uint32 = constructing ? 1 : 0;
        for (let step: uint32 = start; step < path.fields.count() && selected !== null; step += 1) {
            const item = syntax.production(selected);
            if (!is<TypeSequence>(item) || !item.role.same(sequenceRecord)) {
                break;
            }
            selected = maps.select(bindings, types, selected, path.fields.at(step), reports);
            if (reports.stopped()) {
                return null;
            }
        }
        if (!providers.choose(source, path, selected, origins, reports)) {
            return null;
        }
    }
    if (!maps.complete(syntax, reports)) {
        return null;
    }
    return types.internBinding(move(origins));
}

// The binding of a result that nobody has written: the one that the written type has without `origins`. Null without a finding if
// the result is a loan, holds one, or can hold one from more than one input.
export function inferredBinding(
    bindings: Bindings,
    types: mut<Types>,
    callable: CallableOrigins,
    reports: mut<Reports>,
): ResultBindingId | null {
    const syntax = bindings.syntax();
    const site = syntax.span(callable.annotation(syntax));
    const paths = expandOrigins(types, callable.result, true, reports, site);
    if (paths === null) {
        return null;
    }
    if (rowCount(paths) === 0) {
        return types.ownedBinding();
    }
    const transferable = callable.carried(bindings, types, reports);
    if (transferable === null) {
        return null;
    }
    const providers = new Providers(bindings, types, callable, transferable);
    let origins = new ResultBinding(valueMode);
    for (let index: uint32 = 0; index < rowCount(paths); index += 1) {
        const path = rowAt(paths, index);
        if (!path.access.value()) {
            return null;
        }
        const added = providers.fill(site, path, null, origins, reports);
        if (added === null || added > 1) {
            return null;
        }
    }
    return types.internBinding(move(origins));
}
