class Base<N extends comptime<uint32>> { static readonly size = N * 2; }
class Child extends Base<2> { data: int32[Base.size]; }