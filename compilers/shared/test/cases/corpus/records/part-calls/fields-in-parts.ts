function make(): () => int32 { return () => 1; }
export function run(): int32 { const [{ a }, [b]] = [{ a: make() }, [make()]]; return a() + b(); }