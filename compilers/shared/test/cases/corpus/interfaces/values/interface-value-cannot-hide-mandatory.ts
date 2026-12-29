
interface Value { read(): int32; }
interface Other { read(): int32; }
class Both implements Value, Other { read(): int32 { return 1; } }

        class Ticket implements Value {
            read(): int32 { return 1; }
            @finish done(this: owned<Ticket>): void {}
        }
        function hide(): Value { return new Ticket(); }
    export function main(): void {}