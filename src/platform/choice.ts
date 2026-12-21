type Cell<Left, Right> =
    | { readonly left: true; readonly value: Left }
    | { readonly left: false; readonly value: Right };

class Choice<Left, Right> {
    readonly #cell: Cell<Left, Right>;

    private constructor(cell: Cell<Left, Right>) {
        this.#cell = cell;
    }

    static chooseLeft<Left, Right>(value: Left): Choice<Left, Right> {
        return new Choice<Left, Right>({ left: true, value });
    }

    static chooseRight<Left, Right>(value: Right): Choice<Left, Right> {
        return new Choice<Left, Right>({ left: false, value });
    }

    static isLeft<Left, Right>(choice: Choice<Left, Right>): boolean {
        return choice.#cell.left;
    }

    static leftValue<Left, Right>(choice: Choice<Left, Right>): Left {
        if (!choice.#cell.left) throw new Error("Expected left arm");
        return choice.#cell.value;
    }

    static rightValue<Left, Right>(choice: Choice<Left, Right>): Right {
        if (choice.#cell.left) throw new Error("Expected right arm");
        return choice.#cell.value;
    }
}

export type { Choice };
export const chooseLeft = Choice.chooseLeft;
export const chooseRight = Choice.chooseRight;
export const isLeft = Choice.isLeft;
export const leftValue = Choice.leftValue;
export const rightValue = Choice.rightValue;
