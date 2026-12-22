import { legacyArgument, legacyArgumentCount, legacyKind, legacyUngroup, formArrowParameter, formLet,
    formMethod, formParameter, formUsing } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeAccess } from "../diagnostics/dimensions.js";
import { issueARROW02, issueLOAN01 } from "../diagnostics/codes.js";
import { kindAbsence, kindApplication, kindCallable, kindInterface, kindNever, kindUnion, kindVariable } from "../model/type-kinds.js";
import { implicitCopy } from "../model/core.js";
import { actBindLocal, actClosure, actCoalesce, actConditional, actConstantRead, actConstruct, actExplicitCopy,
    actExplicitMove, actExternalValue, actFieldCopy, actFieldRead, actFixedArrayElements, actFixedArrayZero,
    actFunctionValue, actIndexCopy, actIndexRead, actLocalCopy, actMethodCall, actMoveClosure, actOperatorUpdate,
    actParameterCopy, actPayloadCopy, actPayloadRead, actReceiverCopy, actReturn } from "./action-kinds.js";
import type { CapturePlan } from "./environment.js";
import { type NodeList } from "../syntax/node.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../base/ids.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { move, Error, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { supportsCopy } from "../types/relations.js";
import type { Types } from "../types/formation.js";
import { readMode, valueMode, type ResultMode, type ResultBinding, type ResultBindingId } from "../types/origins.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { writable } from "./members.js";
import { selectedSignature } from "./call-targets.js";
import type { Action } from "./action-columns.js";
import type { Actions } from "./operations.js";
import type { Place, Places } from "./places.js";
import { Support, projected, matchesPath, exclusiveInvocation, readCallable, ResultDestination, Loans } from "./loans.js";

function selects(outer: ResultBinding, selected: uint32, inner: ResultBinding, slot: uint32): boolean {
    const target = outer.at(selected);
    const path = inner.at(slot);
    const depth = target.inputDepth;
    if (depth === null) return true;
    const start = target.fieldCount() - depth;
    for (let index: uint32 = 0; index < depth && index < path.fieldCount(); index += 1) {
        if (outer.field(selected, start + index).position !== inner.field(slot, index).position) return false;
    }
    return true;
}

class TransferId implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
}

class Transfer implements ImplicitlyCopyable {
    private readonly binding: ResultBindingId | null;
    readonly slot: uint32;
    readonly outer: TransferId | null;

    constructor(binding: ResultBindingId | null, slot: uint32, outer: TransferId | null) {
        this.binding = binding;
        this.slot = slot;
        this.outer = outer;
    }

    grouped(): boolean { return this.binding === null; }

    contract(): ResultBindingId {
        if (this.binding === null) throw new Error("Grouped payload has no declared origin");
        return this.binding;
    }
}

class Requirement implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly exclusive: boolean;
    readonly required: TypeId | null;
    readonly transfer: TransferId | null;

    constructor(node: NodeId, exclusive: boolean, required: TypeId | null, transfer: TransferId | null) {
        this.transfer = transfer;
        this.node = node;
        this.exclusive = exclusive;
        this.required = required;
    }
}

export class Requirements {
    private pending: List<Requirement>;
    private transfers: List<Transfer> | null;
    readonly exclusive: boolean;
    readonly environment: boolean;
    readonly immediate: boolean;
    readonly guard: boolean;
    readonly replacement: NodeId | null;

    private constructor(access: ResultMode, immediate: boolean, guard: boolean, replacement: NodeId | null) {
        this.pending = createList<Requirement>();
        this.transfers = null;
        this.exclusive = access.mutable();
        this.environment = access.value();
        this.immediate = immediate;
        this.guard = guard;
        this.replacement = replacement;
    }

    static storage(access: ResultMode): Requirements { return new Requirements(access, false, false, null); }
    static operand(access: ResultMode): Requirements { return new Requirements(access, true, false, null); }
    static lock(): Requirements { return new Requirements(readMode, false, true, null); }
    static replace(root: NodeId): Requirements { return new Requirements(valueMode, false, false, root); }

    private push(this: mut<Requirements>, step: Transfer): TransferId {
        if (this.transfers === null) this.transfers = createList<Transfer>();
        const id = new TransferId(rowCount(this.transfers));
        appendRow(this.transfers, step);
        return id;
    }

    group(this: mut<Requirements>, outer: TransferId | null): TransferId {
        return this.push(new Transfer(null, 0, outer));
    }

    private at(id: TransferId): Transfer {
        if (this.transfers === null) throw new Error("Missing result path");
        return rowAt(this.transfers, id.position);
    }

    add(this: mut<Requirements>, demand: Requirement): void { appendRow(this.pending, demand); }

    next(this: mut<Requirements>): Requirement | null {
        if (rowCount(this.pending) === 0) return null;
        const demand = popRow(this.pending);
        // Siblings share a prefix or refer to earlier positions. An inner map
        // cannot be reachable from a demand below its enclosing expression.
        const count: uint32 = demand.transfer === null ? 0 : demand.transfer.position + 1;
        if (this.transfers !== null) {
            while (rowCount(this.transfers) > count) popRow(this.transfers);
        }
        return demand;
    }

    derive(this: mut<Requirements>, ops: Actions, syntax: Syntax, types: Types, action: Action, node: NodeId, signature: TypeId, outer: TransferId | null,
        reports: mut<Reports>): boolean {
        const binding = types.resultBindingId(signature);
        const contract = types.binding(binding);
        const filter = outer === null ? null : this.at(outer);
        if (!reports.admitWork(chargeAccess, contract.count(), syntax.span(node))) return false;
        for (let next = contract.count(); next > 0; next -= 1) {
            const origin = contract.at(next - 1);
            const parameter = origin.parameter;
            // Narrow a known map before walking its inputs. Chains forwarding
            // the same pair must not multiply the two choices at every call.
            if (filter !== null && !filter.grouped()) {
                if (!reports.admitWork(chargeAccess, origin.fieldCount(), syntax.span(node))) return false;
                if (!selects(types.binding(filter.contract()), filter.slot, contract, next - 1)) continue;
            }
            const transfer = this.push(new Transfer(binding, next - 1, outer));
            const exclusive = origin.access.mutable() && !origin.carried;
            if (parameter !== null) {
                const carrier = origin.carried ? types.parameterType(signature, parameter) : null;
                appendRow(this.pending, new Requirement(legacyArgument(syntax, node, parameter), exclusive, carrier, transfer));
            } else if (action.kind.same(actMethodCall)) {
                appendRow(this.pending, new Requirement(ops.methodCall.get(action).target.base, exclusive, origin.carried ? action.type : null, transfer));
            } else throw new Error("Missing origin receiver");
        }
        return true;
    }

    forwardBinding(this: mut<Requirements>, types: Types, writes: mut<Initialization>, sources: mut<List<Support>>,
        binding: uint32, part: Place | null, outer: TransferId | null, site: Span, reports: mut<Reports>): boolean {
        const loan = writes.loanTable().binding(binding);
        const selected = loan.filtered(writes, part, site, reports);
        if (reports.stopped()) return false;
        const count = selected === null ? rowCount(loan.sources) : rowCount(selected);
        if (!reports.admitWork(chargeAccess, count, site)) return false;
        // The closure environment is one group. A place retains its projection.
        const transfer = part === null ? this.group(outer) : outer;
        for (let index: uint32 = 0; index < count; index += 1) {
            const source: Support = selected === null ? rowAt(writes.loanTable().binding(binding).sources, index) : rowAt(selected, index);
            if (!this.forward(types, writes.places(), sources, source, transfer, site, reports)) return false;
        }
        return true;
    }

    forward(types: Types, places: mut<Places>, sources: mut<List<Support>>, source: Support,
        transfer: TransferId | null, site: Span, reports: mut<Reports>): boolean {
        if (transfer === null) {
            appendRow(sources, source);
            return true;
        }
        let path = source.path;
        let cursor: TransferId | null = transfer;
        while (cursor !== null) {
            const step = this.at(cursor);
            cursor = step.outer;
            const length: uint32 = path === null ? 0 : path.fieldCount();
            if (step.grouped()) {
                if (!reports.admitWork(chargeAccess, 1 + length, site)) return false;
                path = null;
                continue;
            }
            const binding = types.binding(step.contract());
            const target = binding.at(step.slot);
            if (!reports.admitWork(chargeAccess, 1 + length + target.fieldCount(), site)) return false;
            const depth = target.inputDepth;
            if (depth !== null && !matchesPath(places, binding, step.slot, target.fieldCount() - depth, path)) return true;
            if (!target.shape.subtree() || depth === null || path === null || length <= depth) {
                path = places.mappedPath(binding, step.slot, null);
            } else if (target.fieldCount() !== 0) {
                path = places.mappedPath(binding, step.slot, path);
            }
        }
        appendRow(sources, path === null && source.path === null ? source : projected(source, path));
        return true;
    }
}

function refuse(syntax: Syntax, node: NodeId, reports: mut<Reports>): null {
    reports.report(Finding.plain(issueLOAN01, syntax.span(node), null));
    return null;
}

// Reborrowing keeps the alias as a parent. Only a value copy can
// follow the storage it names to obtain the loans in that storage.
function contents(syntax: Syntax, builder: BodyBuilder, writes: mut<Initialization>, owner: NodeId,
    source: Place, target: NodeId | null, site: Span, reports: mut<Reports>): Place | null {
    let place = source;
    let suffix: List<Place> | null = null;
    while ((target === null || place.root.position !== target.position) && !writes.captured(place.root)) {
        const binding = builder.action(place.root);
        if (binding === null || !binding.kind.same(actBindLocal) || builder.output.ops.local.get(binding).access.value()) break;
        if (!reports.admitWork(chargeAccess, 1 + place.depth, site)) return null;
        const value = syntax.child(place.root, syntax.childCount(place.root) - 1);
        const initial = builder.action(builder.delivered(syntax, value));
        const direct = writes.locate(builder.output.ops, syntax, owner, initial);
        if (direct === null || direct.grant !== null) break;
        while (place.parent !== null) {
            if (suffix === null) suffix = createList<Place>();
            appendRow(suffix, place);
            place = writes.placeTable().at(place.parent);
        }
        place = direct;
    }
    if (suffix !== null) {
        let places = writes.places();
        while (rowCount(suffix) !== 0) place = places.append(place, popRow(suffix));
    }
    return place;
}

export function dependencies(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: mut<Headers>, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, source: NodeId, type: TypeId, reports: mut<Reports>,
    pending: owned<Requirements>): List<Support> | null {
    const definition = bindings.definition(owner);
    const replacement = pending.replacement;
    let sources = createList<Support>();
    const common = pending.environment && (headers.types().kind(type).same(kindUnion) || headers.types().kind(type).same(kindInterface));
    const initial = common ? pending.group(null) : null;
    const exclusive = pending.exclusive;
    pending.add(new Requirement(source, exclusive, type, initial));
    while (true) {
        const demand = pending.next();
        if (demand === null) break;
        const node = builder.delivered(syntax, demand.node);
        const site = syntax.span(node);
        if (!reports.admitWork(chargeAccess, 1, site)) return null;
        const action = builder.action(node);
        if (action === null) return null;
        const delivered = action.kind.same(actOperatorUpdate) ? headers.types().resultType(builder.output.ops.slot.get(action).signature) : action.type;
        if (headers.types().kind(delivered).same(kindNever)) continue;
        if (action.kind.same(actConditional) || action.kind.same(actCoalesce)) {
            const count = syntax.childCount(node);
            if (builder.output.ops.outcomeOf(action).second) {
                pending.add(new Requirement(syntax.child(node, count - 1), demand.exclusive, demand.required, demand.transfer));
            }
            if (builder.output.ops.outcomeOf(action).first) {
                pending.add(new Requirement(syntax.child(node, count - 2), demand.exclusive, demand.required, demand.transfer));
            }
            continue;
        }
        const carrying = (pending.environment || demand.transfer !== null) && demand.required !== null;
        if (carrying) {
            const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, delivered, node, reports);
            if (profile === null || reports.stopped()) return null;
            if (!profile.canCarry()) continue;
            if (action.kind.same(actMoveClosure) || action.kind.same(actExplicitMove) || action.kind.same(actExplicitCopy)) {
                pending.add(new Requirement(legacyArgument(syntax, node, 0), demand.exclusive, demand.required, demand.transfer));
                continue;
            }
            if (action.kind.same(actClosure)) {
                const binding = writes.loans === null ? null : writes.loans.position(node);
                if (binding !== null && !pending.forwardBinding(headers.types(), writes, sources, binding, null,
                    demand.transfer, site, reports)) return null;
                // A writer needs exclusive invocation even when it owns
                // every capture and therefore borrows no storage.
                const captures: borrow<CapturePlan | null> = builder.output.ops.closure.get(action).captures;
                if (captures !== null && captures.writes) {
                    const root = writes.places().root(node, action.type);
                    const writer = new Support(root, node, true, true, null, false);
                    if (!pending.forward(headers.types(), writes.places(), sources, writer, demand.transfer, site, reports)) return null;
                }
                continue;
            }
            if (action.kind.same(actFunctionValue) || action.kind.same(actExternalValue) || action.kind.same(actConstantRead)
                || action.kind.same(actFixedArrayZero) || (action.kind.same(actConstruct) && builder.output.ops.construction.get(action).initializer === null)) continue;
            if (action.kind.same(actFixedArrayElements)) {
                const count = legacyArgumentCount(syntax, node);
                if (!reports.admitWork(chargeAccess, count, site)) return null;
                const elements = pending.group(demand.transfer);
                for (let slot = count; slot > 0; slot -= 1) {
                    pending.add(new Requirement(legacyArgument(syntax, node, slot - 1), demand.exclusive, demand.required, elements));
                }
                continue;
            }
        }
        let place = writes.locate(builder.output.ops, syntax, definition, action);
        if (!carrying && !demand.exclusive && headers.types().kind(action.type).same(kindCallable)) {
            const exclusiveCall = exclusiveInvocation(builder.output.ops, syntax, bindings, headers, writes, definition, action, site, reports);
            if (reports.stopped()) return null;
            if (exclusiveCall) {
                reports.report(Finding.plain(issueARROW02, site, syntax.span(place === null ? node : place.root)));
                return null;
            }
        }
        if (demand.exclusive) {
            if (!writable(syntax, bindings, headers, owner, builder, node)) return refuse(syntax, node, reports);
            if (demand.required !== null && demand.required.position !== (place === null ? action.type : place.storage).position) {
                const kind = headers.types().kind(action.type);
                if (place === null || action.type.position !== demand.required.position || kind.same(kindAbsence) || kind.same(kindUnion)
                    || kind.same(kindVariable) || kind.same(kindApplication)) return refuse(syntax, node, reports);
                builder.takePayload(demand.node);
            }
        }
        if (place !== null) {
            // A returned address is relative to the selected grant. Its
            // possible owners come from the call, never the call node itself.
            if (place.grant !== null) {
                pending.add(new Requirement(place.root, headers.types().binding(place.grant).access.mutable(), null, demand.transfer));
                continue;
            }
            if (carrying) {
                place = contents(syntax, builder, writes, definition, place, replacement, site, reports);
                if (place === null) return null;
                if (replacement !== null && place.root.position === replacement.position) {
                    if (!pending.forward(headers.types(), writes.places(), sources, new Support(place, node, true, false, null, false), demand.transfer, site, reports)) return null;
                    continue;
                }
                const binding = writes.loans === null ? null : writes.loans.position(place.root);
                if (binding !== null) {
                    if (!pending.forwardBinding(headers.types(), writes, sources, binding, place, demand.transfer, site, reports)) return null;
                    continue;
                }
                const kind = legacyKind(syntax, place.root);
                if (!writes.captured(place.root) && !kind.same(formParameter) && !kind.same(formArrowParameter)
                    && !kind.same(formMethod) && !kind.same(formUsing)) continue;
            } else if (action.kind.same(actLocalCopy) || action.kind.same(actParameterCopy) || action.kind.same(actFieldCopy)
                || action.kind.same(actIndexCopy) || action.kind.same(actPayloadCopy) || action.kind.same(actReceiverCopy)) return refuse(syntax, node, reports);
            if (!pending.forward(headers.types(), writes.places(), sources, new Support(place, node, carrying, demand.exclusive, null, false), demand.transfer, site, reports)) return null;
            continue;
        }
        if (action.kind.same(actFieldRead) || action.kind.same(actIndexRead) || action.kind.same(actPayloadRead)) {
            pending.add(new Requirement(syntax.child(node, 0), demand.exclusive, null, demand.transfer));
            continue;
        }
        const signature = selectedSignature(builder.output.ops, action);
        // Keep the actual temporary as a local origin through the call.
        // Even a temporary with no inner loans cannot support an escape.
        if (pending.immediate && !carrying && !demand.exclusive && (signature === null || headers.types().resultBinding(signature).access.value())) {
            const temporary = new Support(writes.places().root(node, delivered), node, false, false, null, false);
            if (!pending.forward(headers.types(), writes.places(), sources, temporary, demand.transfer, site, reports)) return null;
            const transfer = demand.transfer ?? pending.group(null);
            pending.add(new Requirement(node, false, delivered, transfer));
            continue;
        }
        if (pending.guard && !demand.exclusive && (action.kind.same(actExplicitMove)
            || (signature !== null && headers.types().resultBinding(signature).access.value()))) continue;
        if (signature === null) return refuse(syntax, node, reports);
        const contract = headers.types().resultBinding(signature);
        if ((contract.access.value() && !carrying) || (demand.exclusive && !contract.access.mutable())) return refuse(syntax, node, reports);
        if (!pending.derive(builder.output.ops, syntax, headers.types(), action, node, signature, demand.transfer, reports)) return null;
    }
    return move(sources);
}

export function carriedOrigins(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: mut<Headers>,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, source: NodeId, reports: mut<Reports>): NodeList | null {
    const type = builder.actionType(builder.delivered(syntax, source));
    if (type === null) return null;
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, source, type, reports, Requirements.operand(valueMode));
    if (sources === null || !readCallable(syntax, sources, syntax.span(source), reports)) return null;
    let roots = new IdList<Node>();
    if (rowCount(sources) === 0) return move(roots);
    let seen = new PairIndex();
    if (!reports.admitWork(chargeAccess, rowCount(sources), syntax.span(source))) return null;
    for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
        const current = rowAt(sources, index);
        const root = current.place.root;
        if (seen.insert(root.position, current.carried ? 1 : 0, 0) !== null) continue;
        // Delivery has already resolved every carried input. Following
        // the slot again would read a later installation in that slot.
        roots.append(current.carried ? root : current.site);
    }
    return move(roots);
}

export function resultNeedsCopy(ops: Actions, syntax: Syntax, headers: Headers, node: NodeId, action: Action,
    reports: mut<Reports>): boolean | null {
    const signature = selectedSignature(ops, action);
    if (signature === null) return false;
    const types = headers.types();
    const access = types.resultBinding(signature).access;
    if (access.value()) return false;
    if (access.read() && supportsCopy(types, types.resultType(signature), implicitCopy, reports, syntax.span(node))) return true;
    if (!reports.stopped()) reports.report(Finding.plain(issueLOAN01, syntax.span(node), null));
    return null;
}

export function bindLoan(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: mut<Headers>, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, node: NodeId, contract: ResultBindingId | null,
    destination: TypeId | null, scope: NodeId, intercepted: boolean, reports: mut<Reports>): boolean {
    const action = builder.decision(node);
    const returning = action.kind.same(actReturn);
    if (returning && syntax.childCount(node) === 0) return true;
    const local = action.kind.same(actBindLocal);
    let access: ResultMode;
    let storage: TypeId | null;
    if (action.kind.same(actBindLocal)) {
        access = builder.output.ops.local.get(action).access;
        storage = builder.output.ops.local.get(action).storage;
    } else {
        if (contract === null) throw new Error("Missing result contract");
        access = headers.types().binding(contract).access;
        storage = destination;
    }
    const operand = returning || local ? syntax.child(node, syntax.childCount(node) - 1) : node;
    if (reports.stopped()) return false;
    const environment = access.value();
    if (environment) {
        const type = builder.actionType(legacyUngroup(syntax, operand));
        if (type === null) return true;
        const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, type, operand, reports);
        if (profile === null) return false;
        if (!profile.canCarry()) return true;
    }
    if (storage === null) throw new Error("Missing loan destination");
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, operand, storage, reports, Requirements.storage(access));
    if (sources === null) return false;
    if (environment && rowCount(sources) === 0) return true;
    writes.ensureLoans();
    let protection: List<Support> | null = null;
    if (contract !== null) {
        let result = ResultDestination.returning(intercepted && returning);
        if (!Loans.within(syntax, builder, headers, writes, scope, headers.types().binding(contract),
            sources, syntax.span(operand), reports, result)) return false;
        protection = move(result).takeProtection();
    }
    const mutableCallback = local && legacyKind(syntax, node).same(formLet) && headers.types().kind(storage).same(kindCallable);
    if (environment && !mutableCallback && !readCallable(syntax, sources, syntax.span(operand), reports)) return false;
    if (!writes.live()) return true;
    if (!Loans.acquire(syntax, writes, sources, syntax.span(operand), reports, null)) return false;
    if (local) Loans.bind(writes, node, access.mutable(), move(sources), node);
    else if (returning && contract !== null) Loans.bind(writes, node, access.mutable(), protection === null ? move(sources) : move(protection), scope);
    return true;
}
