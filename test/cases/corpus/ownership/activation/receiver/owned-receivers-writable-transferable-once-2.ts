class Token {
        finish(this: owned<Token>): Token {
            move(this);
            move(this);
            return move(this);
        }
    }export function main(): void {}