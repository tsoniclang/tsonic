
        class Camera {}
        class camera {}
        function Name(x: Camera): int32 { return 1; }
        function name(x: camera): int32 { return 2; }
        export function run(): int32 { return Name(new Camera()) + name(new camera()); }
    export function main(): void {}