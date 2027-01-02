// The written body behind one application of a function, and what the application gives for its parameters.
export class Applied {
    readonly body: uint32;
    owner: string[];
    own: string[];
    policies: uint32[];

    constructor(body: uint32) {
        this.body = body;
        this.owner = [];
        this.own = [];
        this.policies = [];
    }
}
