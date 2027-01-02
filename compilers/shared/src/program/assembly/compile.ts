import { slotClone } from "../../syntax/tokens/operators.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import { BodyStamps } from "../../core/bodies/structure.js";
import type { EntryPoints } from "../rows/driver.js";
import { bindProviders } from "../../signatures/relations/providers.js";
import { admitNative, checkSupplies } from "./native.js";
import { bindRequests, requestsOf } from "./requests.js";
import { recordPatterns } from "../types/patterns.js";
import { validateProgram } from "./validation.js";
import { packedStorage } from "./packed-addresses.js";
import { checkPacking } from "./packed-layouts.js";
import { checkedAttributes } from "./attributes.js";
import { checkDevices } from "./device.js";
import { Id } from "../../base/identity/id.js";
import type { ModuleKey } from "../../source/project.js";
import { Constants, Remains } from "../evaluation/constants.js";
import { Bodies } from "../search/bodies.js";
import { type ExternalKey, type InstanceId, type ModuleConstantKey } from "../../core/storage/key.js";
import { requirements } from "../projection/deliveries.js";
import { IdList } from "../../base/identity/list.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Declaration, type DeclarationId, omittedAlias, spelling } from "../../names/declarations/declaration.js";
import { ConstantValue, DeclaredType, Family } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { appendRow, createList, rowAt, rowCount } from "../../platform/list.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { moduleQuotes } from "../applications/translation.js";
import { checkPairedBodies, compareForms } from "../../signatures/relations/form.js";
import { checkPublicForms } from "../../signatures/relations/portable.js";
import { kindInterface, kindRecord, kindUnion, kindRefined, kindCallable } from "../../types/domains/domains.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import {
    AliasHeader,
    CallableHeader,
    ClassHeader,
    FieldHeader,
    InspectedHeaders,
    InterfaceHeader,
} from "../../signatures/types/publication.js";
import { type HeaderTasks, resolveHeaders } from "../../signatures/headers/headers.js";
import { Routine, TypeAlias } from "../../syntax/nodes/declaration.js";
import type { NodeList } from "../../syntax/nodes/node.js";
import type { Sources } from "../templates/sources.js";
import type { Types } from "../../types/formation/formation.js";
import { Calculations } from "../../types/rows/environments.js";
import { QuotedArguments } from "../../types/formation/quotations.js";
import { declaredField } from "../../types/domains/steps.js";
import {
    ClassType,
    PassingMode,
    Variable,
    ConstructorType,
    InterfaceType,
    Refinement,
    SelectedCall,
    Signature,
    StaticCalculation,
    type TypeId,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import { checkConstructors } from "../../typing/inputs/construction.js";
import { preparePrimitives } from "../../typing/context/context.js";
import { Demand, demandCode, demandProof } from "../applications/demand.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import {
    aliasesOf,
    application,
    DriverBindings,
    publishLayouts,
    reserveExports,
    type Roots,
} from "../applications/entries.js";
import { Intact } from "../rows/intact.js";
import { Evaluations } from "../evaluation/outcomes.js";
import { Made } from "../rows/made.js";
import { Order } from "../evaluation/prerequisites.js";
import {
    AliasName,
    Assembly,
    Program,
    ProgramRows,
    StaticContract,
    StaticMember,
    BinaryMethod,
    Implementation,
    DeclaredField,
    MemberProof,
    OverloadProof,
} from "../rows/program.js";
import { publishClassForms } from "../types/declarations.js";
import { Rounds } from "./rounds.js";
import { prepareKernels } from "./kernels.js";
import { publishComments } from "../applications/comments.js";
import { lines, sites } from "../applications/sites.js";

// Every value that a declaration needs, and the types of all initializers. False after a finding.
function declarations(
    bindings: mut<Bindings>,
    tasks: mut<HeaderTasks>,
    bodies: mut<Bodies>,
    constants: mut<Constants>,
    reports: mut<Reports>,
): boolean {
    constants.requests.number(bindings, tasks);
    let order = new Order(constants.evaluations, bodies, constants.requests);
    const ready = !reports.hasErrors() && order.headers(bindings, tasks, reports);
    if (reports.stopped()) {
        return false;
    }
    // The headers that are complete can be used, also through an interface.
    if (!ready && !tasks.membersReady(bindings, reports)) {
        return false;
    }
    // A bound can refuse an application in an otherwise complete header, also on the way to independent work.
    if (!tasks.settle(bindings, reports)) {
        return false;
    }
    if (!reports.hasErrors() && !bindRequests(bindings, tasks.view(), reports)) {
        return false;
    }
    const intact = reports.hasErrors() ? Intact.after(bindings, tasks, reports) : null;
    return !reports.stopped() && order.types(bindings, tasks, intact, reports);
}

// The functions that the constants of the project can run. They are checked before any of them runs. Null after a finding.
function reachable(
    bindings: Bindings,
    tasks: mut<HeaderTasks>,
    bodies: mut<Bodies>,
    constants: mut<Constants>,
    reports: mut<Reports>,
): IdList<Declaration> | null {
    let order = new Order(constants.evaluations, bodies, constants.requests);
    if (!order.initializers(bindings, tasks, reports)) {
        return null;
    }
    const helpers = order.followedHelpers();
    if (reports.hasErrors()) {
        return move(helpers);
    }
    const headers = tasks.view();
    order.select(bindings, headers);
    return order.functions(bindings, tasks, reports) ? move(helpers) : null;
}

function constructors(bindings: mut<Bindings>, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
    let headers = tasks.view();
    if (!bindProviders(bindings, headers, reports)) {
        return false;
    }
    const syntax = bindings.syntax();
    if (!checkPairedBodies(bindings, headers, reports)) {
        return false;
    }
    if (!moduleQuotes(bindings, headers, reports)) {
        return false;
    }
    if (syntax.modules !== syntax.formEnd() && !compareForms(bindings, headers, reports)) {
        return false;
    }
    if (!checkPublicForms(bindings, headers, reports)) {
        return false;
    }
    return checkConstructors(bindings, headers, reports);
}

// Move existing tables here only when a client will read them after checking.
export class Evidence {
    headers: InspectedHeaders;
    sources: Sources | null;
    types: Types | null;
    constructor() {
        this.sources = null;
        this.types = null;
        this.headers = new InspectedHeaders();
    }
}

// Where the program starts. A library has no main function.
class Start {
    readonly entries: EntryPoints;
    // The places of `code`, in the order of the texts among the files.
    readonly places: NodeList;

    constructor(entries: EntryPoints, places: owned<NodeList>) {
        this.entries = entries;
        this.places = move(places);
    }
}

function independent(
    bindings: Bindings,
    tasks: mut<HeaderTasks>,
    bodies: mut<Bodies>,
    constants: mut<Constants>,
    reports: mut<Reports>,
): void {
    const helpers = reachable(bindings, tasks, bodies, constants, reports);
    if (helpers === null) {
        return;
    }
    let headers = tasks.view();
    constants.independent(bindings, headers, bodies, new Remains(move(helpers), false), reports);
}

// Entry resolution and publication use these same root and row tables.
class Entries {
    readonly roots: borrow<Roots, roots>;
    rows: mut<ProgramRows, rows>;

    constructor(roots: Roots, rows: mut<ProgramRows>) {
        this.roots = roots;
        this.rows = rows;
    }
}

function build(
    bindings: mut<Bindings>,
    tasks: mut<HeaderTasks>,
    output: mut<Entries>,
    bodies: mut<Bodies>,
    reports: mut<Reports>,
): Start | null {
    const roots: borrow<Roots> = output.roots;
    let rows: mut<ProgramRows> = output.rows;
    let constants = new Constants(new Evaluations(reports.evaluation()));
    if (!declarations(bindings, tasks, bodies, constants, reports)) {
        return null;
    }
    if (reports.hasErrors()) {
        independent(bindings, tasks, bodies, constants, reports);
        return null;
    }
    if (!tasks.finishDomains(bindings, reports) || !tasks.finishStorage(bindings, reports)) {
        return null;
    }
    if (reports.hasErrors()) {
        return null;
    }
    if (!constructors(bindings, tasks, reports)) {
        return null;
    }
    const helpers = reachable(bindings, tasks, bodies, constants, reports);
    if (helpers === null) {
        return null;
    }
    let made = new Made();
    if (
        !reports.hasErrors() &&
        (bindings.makes() || tasks.types().calculations.hasDeferred() || tasks.types().calculations.waiting())
    ) {
        const reader = bindings.syntax().file(roots.positions.at(0)).parsed.unit().key().instance;
        let rounds = new Rounds(bindings, tasks, bodies, constants, made);
        if (!rounds.run(reader, reports) && !reports.hasErrors()) {
            return null;
        }
    }
    if (reports.hasErrors()) {
        let partial = tasks.view();
        constants.independent(bindings, partial, bodies, new Remains(move(helpers), true), reports);
        return null;
    }
    // No declaration comes after this.
    let headers = tasks.publish(reports);
    let demand = new Demand(bindings, demandCode);
    let main: InstanceId | null = null;
    if (roots.application) {
        const file = bindings.syntax().file(roots.positions.at(0));
        const entry = application(bindings, headers, file, reports);
        if (entry === null) {
            return null;
        }
        main = demand.reserveDefinition(headers, entry, reports);
    } else {
        for (let i: uint32 = 0; i < roots.positions.count(); i += 1) {
            rows.addLibraryRoot(new Id<ModuleKey>(bindings.syntax().file(roots.positions.at(i)).position));
        }
        const entries = reserveExports(bindings, headers, roots.positions, demand, reports);
        if (entries === null) {
            return null;
        }
        rows.entries = move(entries);
        rows.aliases = aliasesOf(bindings, headers, roots);
    }
    if (reports.stopped() || reports.hasErrors()) {
        return null;
    }
    let driver = new DriverBindings();
    if (!driver.resolve(roots, headers, demand, rows, reports)) {
        return null;
    }
    if (reports.hasErrors() || reports.stopped()) {
        return null;
    }
    if (!constants.finish(demand, headers, bodies, rows, reports)) {
        return null;
    }
    const places = made.places();
    demand.answers.made = move(made);
    let symbolic = new Demand(bindings, demandProof);
    if (!bodies.prove(bindings, headers, symbolic, reports)) {
        return null;
    }
    if (!bodies.collect(bindings, headers, demand, rows, reports)) {
        return null;
    }
    if (!demand.contracts(headers, reports)) {
        return null;
    }
    if (!bodies.finish(0, headers, demand, symbolic, rows, reports)) {
        return null;
    }
    publishDeclarations(bindings, headers, rows);
    publishImports(bindings, headers, rows);
    publishClassForms(bindings, headers, rows);
    if (!publishLayouts(bindings, headers, rows, roots, reports)) {
        return null;
    }
    if (reports.hasErrors() || reports.stopped()) {
        return null;
    }
    return new Start(driver.points(main), move(places));
}

function publishImports(bindings: Bindings, headers: Headers, rows: mut<ProgramRows>): void {
    const syntax = bindings.syntax();
    for (let i: uint32 = 0; i < bindings.importCount(); i += 1) {
        const item = bindings.importAt(i);
        const file = syntax.unitOf(item.local);
        if (file >= syntax.modules) {
            continue;
        }
        const from = new Id<ModuleKey>(file);
        const text = spelling(syntax, item.local);
        const type = item.targets.type;
        if (is<DeclaredType>(type)) {
            const header = headers.at(type.owner);
            if (is<AliasHeader>(header)) {
                if (!headers.types().open(header.target) && bindings.typeCount(type.owner) === 0) {
                    rows.addImport(from, header.target, text, item.renamed);
                }
            } else {
                rows.addImport(from, new Origin(bindings.nameNode(type.owner), roleWritten), text, item.renamed);
            }
        }
        const value = item.targets.value;
        if (is<Family>(value)) {
            for (let j: uint32 = 0; j < value.count(); j += 1) {
                const id = bindings.overload(value, j);
                rows.addImport(from, new Origin(bindings.definition(id), roleWritten), text, item.renamed);
            }
        } else if (is<ConstantValue>(value)) {
            rows.addImport(from, new Origin(bindings.definition(value.owner), roleWritten), text, item.renamed);
        }
    }
}

// A constraint can be forwarded without a call and without a runtime
// interface layout. Keep the declaration, independently of those uses.
function publishContract(
    bindings: Bindings,
    headers: Headers,
    rows: mut<ProgramRows>,
    id: DeclarationId,
    type: TypeId,
): void {
    const required = requirements(bindings, id);
    let members = createList<StaticMember>();
    name(bindings, id, rows);
    for (let i: uint32 = 0; i < required.count(); i += 1) {
        const member = required.at(i);
        const header = headers.at(member);
        if (!is<CallableHeader>(header)) {
            return;
        }
        name(bindings, member, rows);
        const family = bindings.operatorMethod(member);
        appendRow(
            members,
            new StaticMember(
                member,
                rows.nameOfDeclaration(member),
                header.receiver,
                header.signature,
                family === null ? null : family.slot.operation,
            ),
        );
    }
    const contract = new StaticContract(type, rows.nameOfDeclaration(id), move(members));
    rows.addContract(id, move(contract));
}

function nameReceiver(
    headers: Headers,
    rows: mut<ProgramRows>,
    parent: DeclarationId,
    method: DeclarationId,
    receiver: TypeId,
): void {
    const types = headers.types();
    const shape = types.at(receiver).shape;
    if (!is<ClassType>(shape) || !shape.declaration.same(parent)) {
        return;
    }
    for (let i: uint32 = 0; i < shape.actuals.count; i += 1) {
        const item = types.argument(shape.actuals, i);
        const variable = types.at(item).shape;
        if (!is<Variable>(variable) || !variable.declaration.same(method) || variable.asked) {
            continue;
        }
        const formal = types.parameterAt(parent, i);
        if (formal === null) {
            continue;
        }
        let repeated = false;
        for (let j: uint32 = 0; j < shape.actuals.count; j += 1) {
            if (i !== j && types.argument(shape.actuals, j).same(item)) {
                repeated = true;
                break;
            }
        }
        if (!repeated) {
            rows.receiverAliases.insert(method.position, item.position, formal.position);
        }
    }
}

function declareFields(bindings: Bindings, headers: Headers, rows: mut<ProgramRows>, parent: DeclarationId): void {
    let fields = createList<DeclaredField>();
    for (let i: uint32 = 0; i < bindings.fieldCount(parent); i += 1) {
        const id = bindings.fieldAt(parent, i);
        const field = headers.at(id);
        if (!is<FieldHeader>(field)) {
            throw new Error("Missing field header at its declaration");
        }
        const name = spelling(bindings.syntax(), bindings.nameNode(id));
        appendRow(
            fields,
            new DeclaredField(
                id,
                move(name),
                field.type,
                new PassingMode(field.access),
                field.frozen,
                field.restricted,
            ),
        );
    }
    rows.fieldOwners.insert(parent.position, 0, rowCount(rows.fieldDeclarations));
    appendRow(rows.fieldDeclarations, move(fields));
}

function publishDeclarations(bindings: Bindings, headers: Headers, rows: mut<ProgramRows>): void {
    // An alias can supply a spelling even when it is not an export.
    // Publishing it must not make its layout reachable.
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        const header = headers.at(id);
        const syntax = bindings.syntax();
        const definition = bindings.definition(id);
        const parameters = typeParameters(syntax, definition);
        if (is<InterfaceHeader>(header)) {
            publishContract(bindings, headers, rows, id, header.self);
        }
        if (is<CallableHeader>(header)) {
            rows.addGeneric(definition, id);
            rows.recordSignature(id, header.signature, header.receiver);
            const parent = bindings.parent(id);
            if (parent !== null && is<ClassHeader>(headers.at(parent))) {
                rows.enclosing.insert(id.position, 0, parent.position);
                const family = bindings.operatorMethod(id);
                if (family !== null && family.slot.operation !== null) {
                    appendRow(
                        rows.operators,
                        new BinaryMethod(family.slot.operation, memberProof(headers, id, header)),
                    );
                }
                // The function type contains only ordinary parameters. An explicit
                // receiver has its own checked annotation, including restricted receivers.
                const routine = syntax.production(definition);
                if (header.receiver !== null && is<Routine>(routine) && routine.parameters.receiver !== null) {
                    const receiver = headers.typeAt(routine.parameters.receiver.of(definition));
                    if (receiver !== null) {
                        nameReceiver(headers, rows, parent, id, receiver);
                    }
                }
            }
            if (header.external !== null) {
                rows.recordFailure(id, headers.rules(header.external).effects.mayFail);
            }
        }
        if (is<ClassHeader>(header)) {
            declareFields(bindings, headers, rows, id);
            const clone = bindings.operatorFamily(id, slotClone);
            if (clone !== null) {
                rows.cloneMethods.insert(id.position, 0, clone.first.position);
            }
            const hook = headers.dropHook(id);
            if (hook !== null) {
                const method = headers.at(hook);
                if (!is<CallableHeader>(method)) {
                    throw new Error("A drop hook requires a callable declaration");
                }
                rows.hooks.insert(id.position, 0, rowCount(rows.hookProofs));
                appendRow(rows.hookProofs, memberProof(headers, hook, method));
            }
        }
        if (parameters !== null) {
            for (let j: uint32 = 0; j < syntax.childCount(parameters); j += 1) {
                const type = headers.types().parameterAt(id, j);
                if (type !== null) {
                    const node = syntax.child(syntax.child(parameters, j), 0);
                    rows.addParameter(type, spelling(syntax, node));
                }
            }
        }
        if (!is<AliasHeader>(header)) {
            continue;
        }
        const kind = headers.types().kind(header.target);
        if (
            !kind.same(kindRecord) &&
            !kind.same(kindUnion) &&
            !kind.same(kindRefined) &&
            !kind.same(kindCallable) &&
            !is<ClassType>(headers.types().at(header.target).shape) &&
            !(
                is<InterfaceType>(headers.types().at(header.target).shape) &&
                headers.types().argumentCount(header.target) !== 0
            )
        ) {
            continue;
        }
        if (
            parameters !== null &&
            (kind.same(kindUnion) || kind.same(kindRecord)) &&
            !omittedAlias(syntax, definition)
        ) {
            name(bindings, id, rows);
            continue;
        }
        if (syntax.unitOf(definition) < syntax.modules && !omittedAlias(syntax, definition)) {
            const alias = syntax.production(definition);
            if (!is<TypeAlias>(alias)) {
                continue;
            }
            if (alias.parameters !== null || headers.types().open(header.target)) {
                continue;
            }
            name(bindings, id, rows);
            rows.aliasNames.add(new AliasName(header.target, id, bindings.visible(id)));
        }
    }
    const calls = headers.scalarCalls();
    for (let i: uint32 = 0; i < calls.count(); i += 1) {
        const proof = calls.proof(i);
        let winners = createList<OverloadProof>();
        for (let j: uint32 = 0; j < proof.count(); j += 1) {
            const winner = proof.at(j);
            const method = winner.declaration;
            const header = headers.at(method);
            if (!is<CallableHeader>(header)) {
                throw new Error("Missing signature of a proved scalar overload");
            }
            appendRow(
                winners,
                new OverloadProof(
                    memberProof(headers, method, header),
                    winner.members,
                    winner.owner,
                    winner.actuals,
                    winner.signature,
                ),
            );
            name(bindings, method, rows);
        }
        rows.overloadSites.insert(calls.site(i), calls.signature(i), rowCount(rows.overloads));
        appendRow(rows.overloads, move(winners));
    }
    publishImplementations(headers, rows);
}

function memberProof(headers: Headers, method: DeclarationId, header: CallableHeader): MemberProof {
    const waits = header.suspension !== null && header.suspension.waits();
    const native = header.external;
    const executor = native === null ? null : headers.rules(native).effects.needsExecutor;
    return new MemberProof(method, waits, executor);
}

function publishImplementations(headers: Headers, rows: mut<ProgramRows>): void {
    for (let i: uint32 = 0; i < headers.types().count(); i += 1) {
        const receiver = new Id<TypeRow>(i);
        for (let j: uint32 = 0; j < headers.claimCount(receiver); j += 1) {
            const claim = headers.claim(receiver, j);
            const owner = claim.environment.owner;
            const contract = rows.contract(owner);
            if (contract === null) {
                continue;
            }
            let methods = createList<MemberProof | null>();
            const count = rowCount(contract.members);
            for (let k: uint32 = 0; k < count; k += 1) {
                const required = rowAt(contract.members, k).declaration;
                const method = headers.implementation(claim.head, required);
                if (method === null) {
                    appendRow<MemberProof | null>(methods, null);
                    continue;
                }
                const header = headers.at(method);
                if (!is<CallableHeader>(header)) {
                    throw new Error("Missing implementation header");
                }
                appendRow<MemberProof | null>(methods, memberProof(headers, method, header));
            }
            appendRow(
                rows.implementations,
                new Implementation(receiver, owner, claim.environment.actuals, move(methods)),
            );
        }
    }
}

function name(bindings: Bindings, id: DeclarationId, rows: mut<ProgramRows>): void {
    const syntax = bindings.syntax();
    const node = bindings.nameNode(id);
    // Only program modules, the language body and generated text own
    // sites. Type-only modules and comparison forms contribute names.
    const file = syntax.unitOf(node);
    const body = syntax.language();
    const published = file < syntax.modules || (body !== null && file === body) || syntax.computed(node);
    rows.addName(id, spelling(syntax, node), published ? new Origin(node, roleWritten) : null);
}

// Closed types, class constants and external members can name a class without a layout.
function names(bindings: Bindings, types: Types, rows: mut<ProgramRows>): void {
    for (let position: uint32 = 0; position < types.count(); position += 1) {
        const row = types.at(new Id<TypeRow>(position));
        const shape = row.shape;
        if (row.open) {
            continue;
        }
        if (is<ClassType>(shape)) {
            name(bindings, shape.declaration, rows);
        }
        if (is<InterfaceType>(shape)) {
            name(bindings, shape.declaration, rows);
        }
        if (is<Refinement>(shape)) {
            name(bindings, shape.call.target, rows);
        }
        if (is<StaticCalculation>(shape)) {
            const call = shape.operation;
            if (is<SelectedCall>(call)) {
                name(bindings, call.target, rows);
            }
        }
        if (is<ConstructorType>(shape)) {
            name(bindings, shape.declaration, rows);
        }
        if (is<Signature>(shape)) {
            const binding = types.binding(shape.binding);
            for (let i: uint32 = 0; i < binding.count(); i += 1) {
                for (let j: uint32 = 0; j < binding.at(i).fieldCount(); j += 1) {
                    const field = declaredField(binding.field(i, j));
                    if (field !== null) {
                        name(bindings, field, rows);
                    }
                }
            }
        }
    }
    for (let position: uint32 = 0; position < rows.externals.count(); position += 1) {
        const owner = rows.externals.at(new Id<ExternalKey>(position)).declaringClass;
        if (owner !== null) {
            name(bindings, owner, rows);
        }
    }
    for (let position: uint32 = 0; position < rows.moduleConstants.count(); position += 1) {
        const owner = rows.moduleConstants.at(new Id<ModuleConstantKey>(position)).owner;
        if (owner !== null) {
            name(bindings, owner, rows);
        }
    }
}

export function compile(
    bindings: mut<Bindings>,
    roots: Roots,
    reports: mut<Reports>,
    evidence: mut<Evidence>,
): Assembly | null {
    const requests = requestsOf(bindings, reports);
    if (requests === null || !admitNative(bindings, requests.early, reports)) {
        return null;
    }
    const resolved = resolveHeaders(bindings, reports);
    if (resolved === null || reports.stopped()) {
        return null;
    }
    let tasks: HeaderTasks = move(resolved);
    preparePrimitives(tasks.editTypes());
    let rows = new ProgramRows();
    let stamps = new BodyStamps();
    let bodies = new Bodies(roots.wrappers, stamps);
    if (reports.inspecting) {
        bodies.observe();
    }
    let entries = new Entries(roots, rows);
    const ready = build(bindings, tasks, entries, bodies, reports);
    if (ready === null) {
        if (!reports.stopped()) {
            bodies.refused(bindings, tasks, reports);
            if (reports.inspecting) {
                evidence.sources = move(bodies).intoSources();
                evidence.types = move(tasks).intoTypes(reports, evidence.headers);
            }
        }
        return null;
    }
    if (reports.inspecting) {
        evidence.sources = move(bodies).intoSources();
    }
    if (!bindings.syntax().admitPass(chargePublication, reports)) {
        return null;
    }
    const offsets = bindings.syntax().offsets();
    const locations = sites(bindings.syntax(), offsets, ready.places, rows.modules);
    publishComments(bindings.syntax(), locations, rows.comments);
    const attributes = checkedAttributes(bindings, rows, requests.late, reports);
    if (attributes === null || !checkPacking(bindings, tasks, attributes, reports)) {
        return null;
    }
    let types = move(tasks).intoTypes(reports, evidence.headers);
    // Only evaluation reads the arrows of `ast` parameters, and it is over. The program has no AST.
    types.quoted = new QuotedArguments();
    const published = new Calculations();
    const calculations = move(types.calculations);
    types.calculations = move(published);
    move(calculations).publish(types.calculations);
    // A written implementation can be the only mention of its applied interface.
    for (let i: uint32 = 0; i < rowCount(rows.implementations); i += 1) {
        const claim = rowAt(rows.implementations, i);
        let actuals = new IdList<TypeRow>();
        for (let j: uint32 = 0; j < claim.actuals.count; j += 1) {
            actuals.append(types.argument(claim.actuals, j));
        }
        types.nominal(claim.contract, actuals, kindInterface);
    }
    const patterns = recordPatterns(types, rows);
    rows.recordPatterns = move(patterns);
    rows.closeThreadBounds(types);
    names(bindings, types, rows);
    let program = new Program(
        move(types),
        move(rows),
        move(locations),
        lines(bindings.syntax(), offsets),
        ready.entries,
    );
    program.attributes = move(attributes);
    const placements = packedStorage(program, bindings, reports);
    if (placements === null) {
        return null;
    }
    program.placements = move(placements);
    const kernels = prepareKernels(program, bindings, reports);
    if (kernels === null) {
        return null;
    }
    program.kernels = move(kernels);
    if (!checkSupplies(program, bindings, reports) || !checkDevices(program, bindings, reports)) {
        return null;
    }
    if (!validateProgram(program)) {
        throw new Error("Invalid checked program");
    }
    return new Assembly(move(program), move(stamps));
}
