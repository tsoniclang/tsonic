import { drop } from "lang:classes";
import { ListenerGroup } from "./transport-host.js";
export { ListenerGroup, observeTask } from "./transport-host.js";
export class ListenerHold {
    private readonly group: ListenerGroup;

    constructor(group: ListenerGroup) {
        this.group = group;
    }

    @drop
    release(this: mut<ListenerHold>): void {
        try {
            this.group.end();
        } catch {
            // A drop hook cannot replace an error already in flight.
        }
    }
}
