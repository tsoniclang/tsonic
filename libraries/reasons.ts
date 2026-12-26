export class Omission {
    readonly id: string;
    readonly owner: string;
    readonly name: string;
    readonly reason: string;
    constructor(id: string, owner: string, name: string, reason: string) {
        this.id = id;
        this.owner = owner;
        this.name = name;
        this.reason = reason;
    }
}
