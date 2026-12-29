import type { mut, uint32 } from "../../platform/core.js";
import { Id } from "./id.js";
import { Uint32Vector } from "./uint32-vector.js";

// Store only the positions in long work lists. Restore their domain on read.
export class IdList<Row> {
    private positions: Uint32Vector;

    constructor() {
        this.positions = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 {
        return this.positions.count();
    }
    at(position: uint32): Id<Row> {
        return new Id<Row>(this.positions.at(position));
    }
    pop(this: mut<IdList<Row>>): Id<Row> {
        return new Id<Row>(this.positions.pop());
    }
    append(this: mut<IdList<Row>>, id: Id<Row>): void {
        this.positions.append(id.position);
    }
    replace(this: mut<IdList<Row>>, position: uint32, id: Id<Row>): void {
        this.positions.replace(position, id.position);
    }
    clear(this: mut<IdList<Row>>): void {
        this.positions.clear();
    }
    truncate(this: mut<IdList<Row>>, count: uint32): void {
        this.positions.truncate(count);
    }
    reverse(this: mut<IdList<Row>>): void {
        this.reverseFrom(0);
    }

    reverseFrom(this: mut<IdList<Row>>, start: uint32): void {
        let first = start;
        let end = this.positions.count();
        while (end - first > 1) {
            end -= 1;
            const left = this.positions.at(first);
            const right = this.positions.at(end);
            this.positions.replace(first, right);
            this.positions.replace(end, left);
            first += 1;
        }
    }
}
