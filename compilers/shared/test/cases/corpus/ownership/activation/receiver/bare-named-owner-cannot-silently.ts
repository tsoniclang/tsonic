class Token {
        finish(this: owned<Token>): Token { return move(this); }
    }
    export function main(): void {
        const value = new Token();
        value.finish();
    }