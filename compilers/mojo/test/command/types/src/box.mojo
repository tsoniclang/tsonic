from std.memory import ArcPointer


struct Box[Element: Movable & Deinitable](Movable):
    var items: List[Self.Element]

    def __init__(out self):
        self.items = []

    def push(mut self, var item: Self.Element):
        self.items.append(item^)

    def read(self) -> ref[self.items[0]] Self.Element:
        return self.items[0]

    def echo[V: Movable, //](self, var value: V) -> V:
        return value^


struct Key(ImplicitlyCopyable, Identifiable):
    var id: ArcPointer[Int32]

    def __init__(out self, n: Int32):
        self.id = ArcPointer(n)

    def __is__(self, other: Self) -> Bool:
        return self.id is other.id
