class Cell<Extent extends comptime<uint32>, Payload> {}
        class Flag<Value extends comptime<boolean>> {}
        function classify(value: Cell<4, string> | Cell<8, string> | Cell<4, boolean> | Flag<true> | Flag<false>): int32 {
            is<Cell<_, string>>(value);
            if (is<Cell<4, string>>(value)) return 1;
            if (is<Cell<0x4, _>>(value)) return 2;
            if (is<Cell<8, string>>(value)) return 3;
            if (is<Cell<12, string>>(value)) return 4;
            if (is<Flag<true>>(value)) return 5;
            if (is<Flag<false>>(value)) return 6;
            return 7;
        }export function main(): void {}