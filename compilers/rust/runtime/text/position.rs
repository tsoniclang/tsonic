#![forbid(unsafe_code)]

use crate::{Failure, fault, list, needle::Needle};

// Positions carry a native offset. Only a receiver can validate a boundary.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash, Ord, PartialOrd)]
pub struct Position {
    byte: u32,
}

#[inline]
pub(crate) fn position(text: &str, byte: usize) -> Position {
    debug_assert!(text.is_char_boundary(byte));
    Position { byte: list::count(byte) }
}

#[inline]
fn checked(text: &str, pos: Position) -> Result<usize, Failure> {
    let index = pos.byte as usize;
    if text.is_char_boundary(index) { Ok(index) } else { Err(fault::invalidboundary()) }
}

#[inline]
pub fn start(text: &str) -> Position { position(text, 0) }
#[inline]
pub fn end(text: &str) -> Position { position(text, text.len()) }

#[inline]
pub fn find(text: &str, needle: impl Needle) -> Option<Position> {
    Needle::first_in(text, needle).map(|byte| position(text, byte))
}

#[inline]
pub fn find_from(text: &str, needle: impl Needle, from: Position) -> Result<Option<Position>, Failure> {
    let base = checked(text, from)?;
    Ok(Needle::first_in(&text[base..], needle).map(|n| position(text, base + n)))
}

#[inline]
pub fn find_last(text: &str, needle: impl Needle) -> Option<Position> {
    needle.last_in(text).map(|byte| position(text, byte))
}

#[inline]
pub fn after(text: &str, pos: Position, needle: impl Needle) -> Result<Option<Position>, Failure> {
    let at = checked(text, pos)?;
    Ok(needle.prefix_of(&text[at..]).then(|| position(text, at + needle.byte_len())))
}

#[inline]
pub fn next(text: &str, pos: Position) -> Result<Option<Position>, Failure> {
    let at = checked(text, pos)?;
    Ok(text[at..].chars().next().map(|ch| position(text, at + ch.len_utf8())))
}

#[inline]
pub fn previous(text: &str, pos: Position) -> Result<Option<Position>, Failure> {
    let at = checked(text, pos)?;
    Ok(text[..at].chars().next_back().map(|ch| position(text, at - ch.len_utf8())))
}

#[inline]
pub fn code(text: &str, pos: Position) -> Result<Option<u32>, Failure> {
    let at = checked(text, pos)?;
    Ok(text[at..].chars().next().map(u32::from))
}

pub fn at8(text: &str, offset: u32) -> Option<Position> {
    text.is_char_boundary(offset as usize).then(|| position(text, offset as usize))
}
pub fn offset8(text: &str, pos: Position) -> Result<u32, Failure> {
    checked(text, pos).map(list::count)
}
pub fn offset16(text: &str, pos: Position) -> Result<u32, Failure> {
    let byte = checked(text, pos)?;
    Ok(list::count(text[..byte].encode_utf16().count()))
}

pub fn at16(text: &str, offset: u32) -> Option<Position> {
    let mut remaining = offset as usize;
    for (byte, ch) in text.char_indices() {
        if remaining == 0 { return Some(position(text, byte)); }
        remaining = remaining.checked_sub(ch.len_utf16())?;
    }
    (remaining == 0).then(|| end(text))
}

#[inline]
pub fn tail(text: &str, from: Position) -> Result<String, Failure> {
    let first = checked(text, from)?;
    Ok(text[first..].to_owned())
}

#[inline]
pub fn slice(text: &str, from: Position, to: Position) -> Result<String, Failure> {
    bounds(text, from, to).map(|bytes| text[bytes].to_owned())
}

#[inline]
fn bounds(text: &str, from: Position, to: Position) -> Result<std::ops::Range<usize>, Failure> {
    let first = checked(text, from)?;
    let last = checked(text, to)?;
    if first > last { return Err(fault::wrongorder()); }
    Ok(first..last)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn search_keeps_absolute_boundaries() {
        let text = "a😀a";
        for needle in ["", "a", "😀", "a😀", "z", "😀a"] {
            assert_eq!(find(text, needle).map(|p| p.byte as usize), text.find(needle));
            assert_eq!(find_last(text, needle).map(|p| p.byte as usize), text.rfind(needle));
            let found = find_from(text, needle, position(text, 1)).unwrap();
            assert_eq!(found.map(|p| p.byte as usize), text[1..].find(needle).map(|n| n + 1));
        }
    }

    #[test]
    fn scalar_steps_and_conversions() {
        let text = "a😀b";
        let p = next(text, start(text)).unwrap().unwrap();
        let q = after(text, p, "😀").unwrap().unwrap();
        assert_eq!(previous(text, q).unwrap(), Some(p));
        assert_eq!(code(text, p).unwrap(), Some(0x1f600));
        assert_eq!(at16(text, 2), None);
        assert_eq!(at8(text, 2), None);
        assert_eq!(at16(text, 3), Some(q));
        assert_eq!(offset16(text, q).unwrap(), 3);
        assert_eq!(slice(text, p, q).unwrap(), "😀");
        assert_eq!(find_from(text, "", q).unwrap(), Some(q));
        assert_eq!(after(text, q, "x").unwrap(), None);
        assert_eq!(after(text, q, "").unwrap(), Some(q));
        assert_eq!(code(text, end(text)).unwrap(), None);
        assert_eq!(next(text, end(text)).unwrap(), None);
        assert_eq!(previous(text, start(text)).unwrap(), None);
    }

    #[test]
    fn offsets_have_no_owner() {
        assert_eq!(std::mem::size_of::<Position>(), std::mem::size_of::<u32>());
        let p = end(&String::from("a"));
        assert_eq!(p, end("b"));
        assert!(start("c") < p);
        assert_eq!(code("cd", p).unwrap(), Some('d' as u32));
        assert_eq!(tail("ef", p).unwrap(), "f");
        assert_eq!(offset8("g", p).unwrap(), 1);
    }

    #[test]
    fn reject_interior_and_past_end_even_for_empty_matches() {
        let text = "λ";
        for p in [end("a"), end("abc")] {
            assert!(code(text, p).is_err());
            assert!(next(text, p).is_err());
            assert!(previous(text, p).is_err());
            assert!(after(text, p, "").is_err());
            assert!(find_from(text, "", p).is_err());
            assert!(offset8(text, p).is_err());
            assert!(offset16(text, p).is_err());
            assert!(tail(text, p).is_err());
            assert!(slice(text, p, end(text)).is_err());
            assert!(slice(text, start(text), p).is_err());
        }
    }

    #[test]
    fn slice_checks_order_independently_of_boundaries() {
        let text = "}π{";
        let left = find(text, "{").unwrap();
        let right = find(text, "}").unwrap();
        assert!(slice(text, left, right).is_err());
        assert_eq!(slice(text, right, left).unwrap(), "}π");
        assert_eq!(slice(text, left, left).unwrap(), "");
    }
}
