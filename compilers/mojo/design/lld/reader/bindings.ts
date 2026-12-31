import { design } from "../design.js";
import { DocModule } from "./document";
import { HandleLink, NativeLink } from "./links";

export class Binding implements Copy {
    readonly id: string;
    readonly owner: string | null;
    readonly name: string;
    readonly form: string;
    readonly arity: uint32;

    constructor(id: string, owner: string | null, name: string, form: string, arity: uint32) {
        design();
    }
}

export class Bindings {
    entries: Binding[];

    constructor() {
        design();
    }

    describe(
        this: mut<Bindings>,
        home: DocModule,
        name: string,
        links: mut<NativeLink[]>,
        handles: mut<HandleLink[]>,
    ): void {
        design();
    }
}
