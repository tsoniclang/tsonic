import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Closure } from "./closure.js";

class Visit {
    readonly file: uint32;
    edge: uint32 = 0;
    low: uint32;

    constructor(file: uint32, order: uint32) {
        this.file = file;
        this.low = order;
    }
}

export class Components {
    private readonly order: Uint32Vector;
    private readonly limits: Uint32Vector;

    constructor(order: Uint32Vector, limits: Uint32Vector) {
        this.order = order;
        this.limits = limits;
    }

    count(): uint32 { return this.limits.count(); }
    start(group: uint32): uint32 { return group === 0 ? 0 : this.limits.at(group - 1); }
    end(group: uint32): uint32 { return this.limits.at(group); }
    file(position: uint32): uint32 { return this.order.at(position); }
}

function lower(visit: mut<Visit>, candidate: uint32): void {
    if (candidate < visit.low) visit.low = candidate;
}

export function components(closure: Closure): Components {
    const count = closure.syntax.fileCount();
    const visits = new List<Visit>();
    const pending = new Uint32Vector(count);
    const discovered = new Uint32Vector(count);
    const finished = new Uint32Vector(count);
    const files = new Uint32Vector(count);
    const limits = new Uint32Vector(count);
    for (let index: uint32 = 0; index < count; index += 1) {
        discovered.append(0);
        finished.append(0);
    }
    let serial: uint32 = 0;
    for (let file: uint32 = 0; file < count; file += 1) {
        if (discovered.at(file) !== 0) continue;
        serial += 1;
        discovered.replace(file, serial);
        pending.append(file);
        visits.append(new Visit(file, serial));
        while (visits.count() !== 0) {
            const visit = visits.at(visits.count() - 1);
            if (visit.edge < closure.syntax.file(visit.file).parsed.pathCount()) {
                const target = closure.target(visit.file, visit.edge);
                visit.edge += 1;
                if (target === null || target === "Core" || target === "Collections" || target === "Resources" || finished.at(target) !== 0) continue;
                const order = discovered.at(target);
                if (order === 0) {
                    serial += 1;
                    discovered.replace(target, serial);
                    pending.append(target);
                    visits.append(new Visit(target, serial));
                } else lower(visit, order);
                continue;
            }
            visits.pop();
            if (visits.count() !== 0) lower(visits.at(visits.count() - 1), visit.low);
            if (visit.low !== discovered.at(visit.file)) continue;
            while (true) {
                const member = pending.pop();
                finished.replace(member, 1);
                files.append(member);
                if (member === visit.file) break;
            }
            limits.append(files.count());
        }
    }
    return new Components(files, limits);
}
