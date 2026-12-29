class Token {
        value: int32;
        constructor(value: int32) { this.value = value; }
        finish(this: owned<Token>): Token {
            this.value = 4;
            return move(this);
        }
    }
    export function main(): void { new Token(1).finish(); }