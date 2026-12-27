# `new RegExp`: the reader of the shared compiler decides whether the pattern is right, as for a literal.

from .fault import Failure
from .pattern import RegExp
from .pattern_reader import patternMistake
from .pattern_steps import patternsteps


def createpattern(text: String, flags: String, place: StaticString) raises Failure -> RegExp:
    var mistake = patternMistake(text, flags)
    if mistake:
        raise Failure(mistake.take(), place)
    return RegExp(patternsteps(text, flags))


def createpattern(text: String, place: StaticString) raises Failure -> RegExp:
    return createpattern(text, "", place)
