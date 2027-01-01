# Inputs have been validated as Unicode scalar text.
def characterat(text: StringSpan, at: Int) -> UInt32:
    """Decode the complete UTF-8 scalar at a known leading byte within the span. Do not read past its last continuation byte."""
    ...

def characterwidth(code: UInt32) -> UInt32:
    """Count the UTF-8 bytes of one valid scalar so iteration advances exactly to the next leading byte."""
    ...
