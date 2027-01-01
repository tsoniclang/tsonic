// A read union whose alternatives hold loans gives each alternative with the loans that it has.
class Count {
    n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Special {
    readonly base: borrow<Count, base>;
    readonly work: mut<Count, work>;
    constructor(base: Count, work: mut<Count>) {
        this.base = base;
        this.work = work;
    }
}
class Renumber {
    readonly base: borrow<Count, base>;
    constructor(base: Count) {
        this.base = base;
    }
}
class Translation {
    readonly form: borrow<Special | Renumber, form>;
    constructor(form: Special | Renumber) {
        this.form = form;
    }
    value(): uint32 {
        const form: borrow<Special | Renumber> = this.form;
        if (is<Special>(form)) {
            return form.base.n + form.work.n;
        }
        return form.base.n;
    }
}
export function main(): void {
    const base = new Count(3);
    let work = new Count(4);
    const special = new Special(base, work);
    const renumber = new Renumber(base);
    if (new Translation(special).value() !== 7 || new Translation(renumber).value() !== 3) {
        throw new Error("translation");
    }
}
