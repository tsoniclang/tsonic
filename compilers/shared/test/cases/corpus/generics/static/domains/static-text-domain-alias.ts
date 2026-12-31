type Identity<T> = T;
type Text = string;
type TextDomain = Identity<Text>;

function word<N extends comptime<TextDomain>>(): string {
    return N;
}

export function run(): int32 {
    if (word<"ok">() === "ok") {
        return 7;
    }
    return 0;
}
