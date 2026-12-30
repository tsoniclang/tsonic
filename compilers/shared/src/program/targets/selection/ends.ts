// Part 24 §2. Unselected implementations and captures owe no release
// through a private interface or callable in this selection.
import { Id } from "../../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { kindBlock, kindCallable, kindInterface } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { DemandIndex } from "../../rows/demand.js";
import type { Program } from "../../rows/program.js";
import type { Outside } from "../../types/outside.js";
import { CapturePart, copiedHandle, ImplementationPart } from "../../types/type-contents.js";
import type { Context } from "./cycles.js";
import type { Dispatch } from "./dispatch.js";

// Zero means no supplier. Retain the largest requirement on each node.
const noEnvironment: uint32 = 1;
const internalParts: uint32 = 2;
const externalSupplier: uint32 = 3;

function suppliers(program: Program, bodies: BodyList, dispatch: Dispatch): Uint32Vector {
    let result = zeros(dispatch.nodes.count);
    for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
        const source = dispatch.source(i);
        const target = dispatch.target(i);
        let requirement = noEnvironment;
        if (source >= bodies.count) {
            requirement = externalSupplier;
        } else if (source >= bodies.instances && bodies.code(program, source).body.captures.count !== 0) {
            requirement = internalParts;
        }
        if (requirement > result.at(target)) {
            result.replace(target, requirement);
        }
    }
    return move(result);
}

function parts(context: Context, index: DemandIndex, dispatch: Dispatch, known: mut<Uint32Vector>): Graph {
    const count = context.program.types.count();
    let selected = new Graph(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = new Id<TypeRow>(i);
        for (let e = context.contents.first(type); e !== 0; e = context.contents.next(e)) {
            const edge = context.contents.edge(e);
            const path = edge.path;
            if (
                !edge.owned ||
                (is<CapturePart>(path) && !dispatch.supplies(context.bodies.closure(path.closure), type))
            ) {
                continue;
            }
            if (is<ImplementationPart>(path)) {
                if (!index.delivery(path.delivery)) {
                    continue;
                }
                // A loan identifies its supplier but leaves the end with the lender.
                const node = dispatch.nodes.value(type);
                if (known.at(node) < internalParts) {
                    known.replace(node, internalParts);
                }
                if (!index.ownsDelivery(path.delivery)) {
                    continue;
                }
            }
            selected.connect(edge.type.position, i);
        }
    }
    return move(selected);
}

export class SelectedEnds {
    private readonly owners: Graph;
    private readonly internal: Uint32Vector;
    private readonly empty: Uint32Vector;
    private readonly work: Uint32Vector;

    constructor(context: Context, index: DemandIndex, dispatch: Dispatch, outside: Outside) {
        const program: borrow<Program> = context.program;
        let selected = suppliers(program, context.bodies, dispatch);
        const edges = parts(context, index, dispatch, selected);
        const count = program.types.count();
        let empty = zeros(count);
        let internal = zeros(count);
        let work = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            const kind = program.types.kind(type);
            if (kind.same(kindBlock) || copiedHandle(program, type)) {
                empty.replace(i, 1);
                continue;
            }
            if ((kind.same(kindCallable) || kind.same(kindInterface)) && !outside.gives(type)) {
                const known = selected.at(dispatch.nodes.value(type));
                const plan = program.rows.cleanup(type);
                if ((known === noEnvironment || known === internalParts) && (plan === null || plan.hook === null)) {
                    internal.replace(i, 1);
                    if (known === noEnvironment) {
                        empty.replace(i, 1);
                    }
                    continue;
                }
            }
            if (context.contents.directVisible(type)) {
                work.replace(i, 1);
            }
        }
        edges.spreadExcept(work, empty);
        this.owners = move(edges);
        this.internal = move(internal);
        this.empty = move(empty);
        this.work = move(work);
    }

    owned(): borrow<Graph, this> {
        return this.owners;
    }

    closed(type: TypeId): boolean {
        return this.internal.at(type.position) !== 0;
    }

    environmentFree(type: TypeId): boolean {
        return this.empty.at(type.position) !== 0;
    }
    visible(type: TypeId): boolean {
        return this.work.at(type.position) !== 0;
    }

    spread(active: mut<Uint32Vector>): void {
        this.owners.spreadExcept(active, this.empty);
    }
}
