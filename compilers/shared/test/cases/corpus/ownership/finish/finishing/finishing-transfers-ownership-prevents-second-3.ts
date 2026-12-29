class Builder {
        finish(this: owned<Builder>): void {}
        append(): void {}
    }
    export function main(): void {
        const builder = new Builder();
        move(builder).finish();builder.append();}