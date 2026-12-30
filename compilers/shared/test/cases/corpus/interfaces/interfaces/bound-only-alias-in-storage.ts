interface Equal { compare(other: this): boolean; } type Matches = Equal; class Storage { field: Matches; constructor(x: int32) {} }
