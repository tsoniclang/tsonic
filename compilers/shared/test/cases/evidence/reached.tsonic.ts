// The checked bodies available to one entry and reached by a call or a release.
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import type { BodyRows } from "../../../src/core/bodies/body.js";
import { Convert } from "../../../src/core/operations/compute.js";
import { type Exit, Leave } from "../../../src/core/operations/control.js";
import type { Operation } from "../../../src/core/operations/operation.js";
import type { ClosureKey, InstanceKey } from "../../../src/core/storage/key.js";
import type { Place } from "../../../src/core/storage/place.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { Closure } from "../../../src/names/bindings/closure.js";
import { bodyOf } from "../../../src/names/bindings/locals.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List } from "../../../src/platform/list.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { written } from "../../../src/program/rows/order.js";
import type { Program } from "../../../src/program/rows/program.js";
import { invoked } from "./invoked.tsonic.js";
import type { SourceProject } from "../../../src/project/project.js";
import { Arrow } from "../../../src/syntax/nodes/expression.js";
import type { Node, NodeId } from "../../../src/syntax/nodes/node.js";
import type { Production } from "../../../src/syntax/nodes/production.js";
import type { Syntax } from "../../../src/syntax/tree/tree.js";
import { kindCallable, kindStaticValue, kindTypeConstructor } from "../../../src/types/domains/domains.js";
import type { Types } from "../../../src/types/formation/formation.js";
import { StaticCalculation, type TypeRow } from "../../../src/types/rows/type-rows.js";

// Reopen the input modules with the compiler's own discovery and parser. Published programs retain origins, not syntax.
function source(project: mut<SourceProject>): Syntax {
    let progress = project.finish();
    if (progress === null || progress.failed()) {
        throw new Error("Expected a complete project");
    }
    let closure = new Closure();
    const items = progress.collection.admitted.take();
    if (progress.reports === null) {
        throw new Error("Missing reports");
    }
    const syntax = progress.collection.discovery.close(
        progress.collection.admitted.catalog,
        progress.collection.admitted.paths,
        closure,
        move(items),
        progress.reports,
    );
    if (syntax === null) {
        throw new Error("Missing syntax");
    }
    return move(syntax);
}

export class Observations {
    operations: List<Operation>;
    statements: List<Production>;
    exits: List<Exit>;
    conversions: List<string>;
    types: List<TypeRow>;

    constructor() {
        this.operations = createList<Operation>();
        this.statements = createList<Production>();
        this.exits = createList<Exit>();
        this.conversions = createList<string>();
        this.types = createList<TypeRow>();
    }
}

// An arrow has a body of its own. Only a call of that body can give evidence for its statements.
function statements(found: mut<Observations>, syntax: Syntax, node: NodeId): void {
    if (node.position >= syntax.count()) {
        return;
    }
    const owner = syntax.production(node);
    const root = is<Arrow>(owner) ? owner.body.of(node) : bodyOf(syntax, node);
    if (root === null) {
        return;
    }
    const end = syntax.subtreeEnd(root);
    let position = root.position;
    while (position < end) {
        const id = new Id<Node>(position);
        const row = syntax.production(id);
        if (is<Arrow>(row)) {
            position = syntax.subtreeEnd(id);
        } else {
            appendRow<Production>(found.statements, row);
            position += 1;
        }
    }
}

// Only value types. A static argument and a type constructor can occur among the arguments of a type.
function collectTypes(found: mut<Observations>, program: Program, pending: mut<IdList<TypeRow>>): void {
    const types: borrow<Types> = program.types;
    let seen = zeros(types.count());
    while (pending.count() !== 0) {
        const id = pending.pop();
        if (seen.at(id.position) !== 0) {
            continue;
        }
        seen.replace(id.position, 1);
        if (types.open(id)) {
            throw new Error("Open type in a closed body");
        }
        const kind = types.kind(id);
        if (kind.same(kindStaticValue) || kind.same(kindTypeConstructor)) {
            continue;
        }
        appendRow(found.types, types.at(id));
        if (kind.same(kindCallable)) {
            pending.append(types.resultType(id));
            for (let i: uint32 = 0; i < types.parameterCount(id); i += 1) {
                pending.append(types.parameterType(id, i));
            }
        } else if (types.applied(id)) {
            for (let i: uint32 = 0; i < types.argumentCount(id); i += 1) {
                pending.append(types.argument(id, i));
            }
        } else {
            for (let i: uint32 = 0; i < types.partCount(id); i += 1) {
                pending.append(types.part(id, i));
            }
        }
        const layout = program.rows.classLayout(id);
        if (layout === null) {
            continue;
        }
        for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
            pending.append(program.rows.fields.at(program.rows.pool.at(layout.fields, i)).type);
        }
    }
}

// Negative control. Give the collector an actual open size from the template.
export function observeOpenSize(program: Program): void {
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const id = new Id<TypeRow>(i);
        if (!is<StaticCalculation>(program.types.at(id).shape)) {
            continue;
        }
        let found = new Observations();
        let pending = new IdList<TypeRow>();
        pending.append(id);
        collectTypes(found, program, pending);
        return;
    }
    throw new Error("Missing open size in the control");
}

// Control for the distinction between the full table and reachable values.
// Keep the full table out of the observations used for coverage.
export function tableTypes(program: Program): Observations {
    let found = new Observations();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        appendRow(found.types, program.types.at(new Id<TypeRow>(i)));
    }
    return move(found);
}

export function observe(program: Program, project: mut<SourceProject>, entry: uint32): Observations {
    const syntax = source(project);
    const bodies = new BodyList(program);
    const reached = invoked(program, bodies, program.rows.entries.at(new Id<Entry>(entry)));
    let found = new Observations();
    let pending = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < bodies.count; i += 1) {
        if (reached.at(i) === 0) {
            continue;
        }
        if (i < bodies.instances) {
            const row = program.rows.instances.at(new Id<InstanceKey>(i));
            statements(found, syntax, row.origin.node);
            pending.append(row.signature.result);
        } else {
            const row = program.rows.closures.at(new Id<ClosureKey>(i - bodies.instances));
            statements(found, syntax, row.origin.node);
            pending.append(row.signature.result);
        }
        const code = bodies.code(program, i);
        const rows: borrow<BodyRows> = code.body.rows;
        const order = written(rows, code.body.root);
        for (let j: uint32 = 0; j < order.count(); j += 1) {
            const op = rows.operations.at(order.at(j)).operation;
            appendRow(found.operations, op);
            if (is<Leave>(op)) {
                appendRow(found.exits, op.exit);
            }
            if (is<Convert>(op)) {
                appendRow(found.conversions, op.rule.label);
            }
        }
        for (let j: uint32 = 0; j < rows.slots.count(); j += 1) {
            pending.append(rows.slots.at(new Id<Slot>(j)).type);
        }
        for (let j: uint32 = 0; j < rows.places.count(); j += 1) {
            pending.append(rows.places.at(new Id<Place>(j)).type);
        }
    }
    collectTypes(found, program, pending);
    return move(found);
}
