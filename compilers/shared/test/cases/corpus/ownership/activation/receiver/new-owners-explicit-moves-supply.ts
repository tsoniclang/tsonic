class Token {
        finish(this: owned<Token>): Token { return move(this); }
    }
    export function main(): void {
        new Token().finish();
        let value = new Token();
        move(value).finish();
        value = new Token();
    }