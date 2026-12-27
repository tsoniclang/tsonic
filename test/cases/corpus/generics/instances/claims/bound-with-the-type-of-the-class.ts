interface Pair<A, B> { second(): B; }
class P implements Pair<int32, string> { constructor() {} second(): string { return "p"; } }
class C<A> { constructor() {} read<B, S extends Pair<A, B>>(s: S): origins<B, s> { return s.second(); } }
export function run(): string { return new C<int32>().read(new P()); }