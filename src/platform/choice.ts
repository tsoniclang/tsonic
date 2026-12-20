type Cell<Left, Right> =
    | { readonly left: true; readonly value: Left }
    | { readonly left: false; readonly value: Right };

export class Choice<Left, Right> {
    readonly #cell: Cell<Left, Right>;

    private constructor(cell: Cell<Left, Right>) {
        this.#cell = cell;
    }

    static left<Left, Right>(value: Left): Choice<Left, Right> {
        return new Choice<Left, Right>({ left: true, value });
    }

    static right<Left, Right>(value: Right): Choice<Left, Right> {
        return new Choice<Left, Right>({ left: false, value });
    }

    isLeft(): boolean {
        return this.#cell.left;
    }

    left(): Left {
        if (!this.#cell.left) throw new Error("Expected left arm");
        return this.#cell.value;
    }

    right(): Right {
        if (this.#cell.left) throw new Error("Expected right arm");
        return this.#cell.value;
    }
}
