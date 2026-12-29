import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../../platform/list.js";
import { editLast } from "../../base/order/stack.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Closure } from "../bindings/closure.js";

class Visit {
    readonly file: uint32;
    edge: uint32;
    low: uint32;

    constructor(file: uint32, order: uint32) {
        this.edge = 0;
        this.file = file;
        this.low = order;
    }
}

export class Components {
    private order: Uint32Vector;
    private limits: Uint32Vector;

    constructor(syntax: Syntax, closure: Closure) {
        const count = syntax.fileCount();
        this.order = new Uint32Vector(count);
        this.limits = new Uint32Vector(count);
        let visits = createList<Visit>();
        let pending = new Uint32Vector(count);
        let discovered = new Uint32Vector(count);
        let finished = new Uint32Vector(count);
        for (let index: uint32 = 0; index < count; index += 1) {
            discovered.append(0);
            finished.append(0);
        }
        let serial: uint32 = 0;
        for (let file: uint32 = 0; file < count; file += 1) {
            if (discovered.at(file) !== 0) {
                continue;
            }
            serial += 1;
            discovered.replace(file, serial);
            pending.append(file);
            appendRow(visits, new Visit(file, serial));
            while (rowCount(visits) !== 0) {
                let visit = editLast(visits);
                const unit: borrow<ParsedFile> = syntax.file(visit.file).parsed;
                if (visit.edge < unit.pathCount() + closure.ambients.count()) {
                    const edge = closure.edge(visit.file, visit.edge, unit);
                    visit.edge += 1;
                    if (edge === null) {
                        continue;
                    }
                    const target = edge.position;
                    if (finished.at(target) !== 0) {
                        continue;
                    }
                    const order = discovered.at(target);
                    if (order === 0) {
                        serial += 1;
                        discovered.replace(target, serial);
                        pending.append(target);
                        appendRow(visits, new Visit(target, serial));
                    } else {
                        lower(visit, order);
                    }
                    continue;
                }
                const finishedVisit = popRow(visits);
                if (rowCount(visits) !== 0) {
                    lower(editLast(visits), finishedVisit.low);
                }
                if (finishedVisit.low !== discovered.at(finishedVisit.file)) {
                    continue;
                }
                while (true) {
                    const member = pending.pop();
                    finished.replace(member, 1);
                    this.order.append(member);
                    if (member === finishedVisit.file) {
                        break;
                    }
                }
                this.limits.append(this.order.count());
            }
        }
    }

    count(): uint32 {
        return this.limits.count();
    }
    start(group: uint32): uint32 {
        return group === 0 ? 0 : this.limits.at(group - 1);
    }
    end(group: uint32): uint32 {
        return this.limits.at(group);
    }
    file(position: uint32): uint32 {
        return this.order.at(position);
    }
}

function lower(visit: mut<Visit>, candidate: uint32): void {
    if (candidate < visit.low) {
        visit.low = candidate;
    }
}
