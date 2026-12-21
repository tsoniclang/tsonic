type Cell<Left, Right> =
    | { readonly left: true; readonly value: Left }
    | { readonly left: false; readonly value: Right };

class Choice<Left, Right> {
    #cell: Cell<Left, Right> | null;

    private constructor(cell: Cell<Left, Right>) {
        this.#cell = cell;
    }

    #active(): Cell<Left, Right> {
        if (this.#cell === null) throw new Error("Consumed choice");
        return this.#cell;
    }

    static chooseLeft<Left, Right>(value: Left): Choice<Left, Right> {
        return new Choice<Left, Right>({ left: true, value });
    }

    static chooseRight<Left, Right>(value: Right): Choice<Left, Right> {
        return new Choice<Left, Right>({ left: false, value });
    }

    static isLeft<Left, Right>(choice: Choice<Left, Right>): boolean {
        return choice.#active().left;
    }

    static leftValue<Left, Right>(choice: Choice<Left, Right>): Left {
        const cell = choice.#active();
        if (!cell.left) throw new Error("Expected left arm");
        return cell.value;
    }

    static rightValue<Left, Right>(choice: Choice<Left, Right>): Right {
        const cell = choice.#active();
        if (cell.left) throw new Error("Expected right arm");
        return cell.value;
    }

    static takeLeft<Left, Right>(choice: Choice<Left, Right>): Left {
        const cell = choice.#active();
        choice.#cell = null;
        if (!cell.left) throw new Error("Expected left arm");
        return cell.value;
    }

    static takeRight<Left, Right>(choice: Choice<Left, Right>): Right {
        const cell = choice.#active();
        choice.#cell = null;
        if (cell.left) throw new Error("Expected right arm");
        return cell.value;
    }
}

export type { Choice };
export const chooseLeft = Choice.chooseLeft;
export const chooseRight = Choice.chooseRight;
export const isLeft = Choice.isLeft;
export const leftValue = Choice.leftValue;
export const rightValue = Choice.rightValue;
export const takeLeft = Choice.takeLeft;
export const takeRight = Choice.takeRight;
