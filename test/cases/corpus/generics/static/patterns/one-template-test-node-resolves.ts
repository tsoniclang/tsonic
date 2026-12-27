class Dim<Extent extends comptime<uint32>> {}
        function probe<Extent extends comptime<uint32>>(value: Dim<4> | Dim<8>): boolean {
            return is<Dim<Extent>>(value);
        }
        function run(first: Dim<4>, second: Dim<8>): boolean {
            probe<4>(first);
            probe<8>(second);
            return true;
        }export function main(): void {}