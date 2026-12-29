// Part 24 §2. A selected function table can have no environment even
// though the checked program contains other closures of the same type.
import { Id } from "../../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { kindBlock, kindCallable } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import type { Outside } from "../../types/outside.js";
import { CapturePart, copiedHandle, type TypeContents } from "../../types/type-contents.js";
import type { Dispatch } from "./dispatch.js";

// Zero means no supplier. Retain the largest requirement on each node.
const noEnvironment: uint32 = 1;
const internalEnvironment: uint32 = 2;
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
            requirement = internalEnvironment;
        }
        if (requirement > result.at(target)) {
            result.replace(target, requirement);
        }
    }
    return move(result);
}

function parts(program: Program, bodies: BodyList, contents: TypeContents, dispatch: Dispatch): Graph {
    let selected = new Graph(program.types.count());
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        for (let e = contents.first(type); e !== 0; e = contents.next(e)) {
            const edge = contents.edge(e);
            const path = edge.path;
            if (edge.owned && (!is<CapturePart>(path) || dispatch.supplies(bodies.closure(path.closure), type))) {
                selected.connect(edge.type.position, i);
            }
        }
    }
    return move(selected);
}

export class SelectedEnds {
    private readonly captures: Graph;
    private readonly internal: Uint32Vector;
    private readonly empty: Uint32Vector;
    private readonly work: Uint32Vector;

    constructor(program: Program, bodies: BodyList, contents: TypeContents, dispatch: Dispatch, outside: Outside) {
        const selected = suppliers(program, bodies, dispatch);
        const edges = parts(program, bodies, contents, dispatch);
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
            if (kind.same(kindCallable) && !outside.gives(type) && !contents.hasExplicitHook(type)) {
                const known = selected.at(dispatch.nodes.value(type));
                if (known === noEnvironment || known === internalEnvironment) {
                    internal.replace(i, 1);
                    if (known === noEnvironment) {
                        empty.replace(i, 1);
                    }
                    continue;
                }
            }
            if (contents.directVisible(type)) {
                work.replace(i, 1);
            }
        }
        edges.spreadExcept(work, empty);
        this.captures = move(edges);
        this.internal = move(internal);
        this.empty = move(empty);
        this.work = move(work);
    }

    owned(): borrow<Graph, this> {
        return this.captures;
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
        this.captures.spreadExcept(active, this.empty);
    }
}
