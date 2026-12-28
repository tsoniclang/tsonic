// The header survives payload retirement while observers still exist.
export class Counts<C> {
    readonly strong: origins<C, strong>;
    readonly weak: origins<C, weak>;

    constructor(strong: owned<C>, weak: owned<C>) {
        this.strong = move(strong);
        this.weak = move(weak);
    }
}
