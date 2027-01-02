export class Remark {
    readonly doc: boolean;
    readonly text: string;
    constructor(doc: boolean, text: string) {
        this.doc = doc;
        this.text = text;
    }
}

export class Notes {
    blankBefore: boolean;
    before: Remark[];
    after: Remark[];
    constructor() {
        this.blankBefore = false;
        this.before = [];
        this.after = [];
    }
}
