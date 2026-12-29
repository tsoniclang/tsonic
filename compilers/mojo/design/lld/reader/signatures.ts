import { design } from "../design.js";

export class TypeText {
    readonly name: string;
    readonly inputs: TypeText[];

    constructor(name: string, inputs: owned<TypeText[]>) {
        design();
    }

    text(): string {
        design();
    }
}

export function typeText(text: string): TypeText | null {
    design();
}
