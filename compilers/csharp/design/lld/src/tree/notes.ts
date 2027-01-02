import { design } from "../design.js";

/** [lld] One authored line without delimiters. Only the writer selects the C# prefix. */
export class Remark {
    readonly doc: boolean;
    readonly text: string;
    constructor(doc: boolean, text: string) {
        design();
    }
}

/** [lld] Attach leading and trailing lines to the first and last emitted nodes at the selected site. */
export class Notes {
    blankBefore: boolean;
    before: Remark[];
    after: Remark[];
    constructor() {
        design();
    }
}
