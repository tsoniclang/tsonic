export class Omission {
    forms: string[] | null;
    readonly id: string;
    readonly owner: string;
    readonly name: string;
    readonly reason: string;
    constructor(id: string, owner: string, name: string, reason: string) {
        this.forms = null;
        this.id = id;
        this.owner = owner;
        this.name = name;
        this.reason = reason;
    }
}
