export declare class ListenerGroup implements ImplicitlyCopyable {
    end(): void;
}

export class ListenerHold {
    private readonly group: ListenerGroup;

    constructor(group: ListenerGroup) {
        this.group = group;
    }

    @drop
    release(this: mut<ListenerHold>): void {
        this.group.end();
    }
}

export declare function observeTask(task: owned<Task<void>>, onFailure: owned<(error: Error) => void>): void;
