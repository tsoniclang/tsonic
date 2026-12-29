interface Finish<T> { finish(this: owned<this>): T; }class Good implements Finish<Good> {
        finish(this: owned<Good>): Good { return move(this); }
    }export function main(): void {}