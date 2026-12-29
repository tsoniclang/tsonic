// One of two values.
export class Choice<Left, Right> {
    left: Left | null;
    right: Right | null;

    // One of them is set at once by the function that makes the choice.
    constructor() {
        this.left = null;
        this.right = null;
    }
}

export function isLeft<Left, Right>(choice: Choice<Left, Right>): boolean {
    return choice.left !== null;
}

export function leftValue<Left, Right>(choice: Choice<Left, Right>): borrow<Left, choice> {
    if (choice.left === null) {
        throw new Error("Expected left arm");
    }
    return choice.left;
}

export function rightValue<Left, Right>(choice: Choice<Left, Right>): borrow<Right, choice> {
    if (choice.right === null) {
        throw new Error("Expected right arm");
    }
    return choice.right;
}
