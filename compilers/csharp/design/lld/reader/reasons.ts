import { design } from "../design.js";

export class Omission {
    forms: string[] | null;
    readonly id: string;
    readonly owner: string;
    readonly name: string;
    readonly reason: string;
    constructor(id: string, owner: string, name: string, reason: string) {
        design();
    }
}
