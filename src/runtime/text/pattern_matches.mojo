# The sequence of `findAll`: a frame that is written by hand.

from .block import Address
from .fault import Failure
from .frame import Base, Step, Stepped, closed, makeframe, stepends, stepitem
from .pattern import Match, RegExp, beyond, matched
from .pattern_search import Range


struct Matches(Stepped):
    """The frame of the sequence of `findAll`. It searches only when the next match is asked for."""

    var base: Base[Match]
    var pattern: RegExp
    var text: String
    var at: Int

    def __init__(out self, pattern: RegExp, text: String):
        self.base = Base[Match]()
        self.pattern = pattern.copy()
        self.text = text
        self.at = 0

    def step(mut self) raises Failure -> Step:
        if self.base.head.closing:
            raise closed()
        if self.at > self.text.byte_length():
            return stepends
        var found = matched(self.pattern, self.text, self.at)
        if not found:
            return stepends
        ref here = found.value()
        self.at = beyond(self.text, Range(here.start, here.end))
        self.base.value.fill(found.take())
        return stepitem


def findall(pattern: RegExp, text: String) -> Address:
    """The frame of the matches. Its number is 0."""
    return makeframe(Matches(pattern, text), 0)
