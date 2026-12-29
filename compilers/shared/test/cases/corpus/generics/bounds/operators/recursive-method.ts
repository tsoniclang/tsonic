class L implements Add {
    static [operators.add]<T extends Add>(a: L, b: T): L { return new L(); }
}
