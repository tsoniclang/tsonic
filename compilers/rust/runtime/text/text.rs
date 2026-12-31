#![forbid(unsafe_code)]

use std::cmp::Ordering;
use std::fmt;
use std::hash::{Hash, Hasher};
use std::ops::{Deref, Range};
use std::sync::Arc;

#[derive(Clone)]
pub struct Text(Storage);

#[derive(Clone)]
enum Storage {
    Literal(&'static str),
    Whole(Arc<String>),
    Part(Arc<String>, Range<u32>),
    Wide(Arc<Wide>),
}

struct Wide {
    data: Arc<String>,
    bytes: Range<usize>,
}

fn compact(bytes: &Range<usize>) -> Option<Range<u32>> {
    Some(u32::try_from(bytes.start).ok()?..u32::try_from(bytes.end).ok()?)
}

impl Text {
    #[inline]
    pub const fn literal(value: &'static str) -> Self {
        Self(Storage::Literal(value))
    }

    #[inline]
    pub fn integer(value: impl fmt::Display) -> Self {
        Self::from(value.to_string())
    }

    #[inline]
    pub fn as_str(&self) -> &str {
        match &self.0 {
            Storage::Literal(value) => value,
            Storage::Whole(data) => data,
            Storage::Part(data, bytes) => &data[bytes.start as usize..bytes.end as usize],
            Storage::Wide(view) => &view.data[view.bytes.clone()],
        }
    }

    // The bytes as a part of this text, without a copy. It panics like the index of a str when a bound is outside, inside
    // of a scalar or after the end of the range.
    pub fn range(&self, bytes: Range<usize>) -> Self {
        let _ = &self.as_str()[bytes.clone()];
        self.part(bytes)
    }

    // Callers supply scalar boundaries from the source text. Keep one owner
    // and absolute bounds, even when the source already selects a part.
    pub(crate) fn part(&self, bytes: Range<usize>) -> Self {
        if bytes.is_empty() { return Self::literal(""); }
        if bytes.start == 0 && bytes.end == self.len() { return self.clone(); }
        debug_assert!(self.get(bytes.clone()).is_some());
        let (data, offset) = match &self.0 {
            Storage::Literal(value) => return Self::literal(&value[bytes]),
            Storage::Whole(data) => (data, 0),
            Storage::Part(data, original) => (data, original.start as usize),
            Storage::Wide(view) => (&view.data, view.bytes.start),
        };
        let bytes = offset + bytes.start..offset + bytes.end;
        Self(match compact(&bytes) {
            Some(range) => Storage::Part(data.clone(), range),
            None => Storage::Wide(Arc::new(Wide { data: data.clone(), bytes })),
        })
    }

    #[inline]
    pub fn extend(&mut self, part: &str) {
        if part.is_empty() { return; }
        if let Storage::Whole(data) = &mut self.0 {
            if let Some(buffer) = Arc::get_mut(data) {
                buffer.push_str(part);
                return;
            }
        }
        *self = join(&[self, part]);
    }

    // Writes a number, a truth value or a character without a text of its own.
    #[inline]
    pub fn append(&mut self, part: impl fmt::Display) {
        if let Storage::Whole(data) = &mut self.0 {
            if let Some(buffer) = Arc::get_mut(data) {
                return fmt::Write::write_fmt(buffer, format_args!("{part}")).unwrap();
            }
        }
        *self = Self::from(format!("{self}{part}"));
    }
}

impl From<String> for Text {
    fn from(value: String) -> Self {
        if value.is_empty() { Self::literal("") } else { Self(Storage::Whole(Arc::new(value))) }
    }
}

impl From<&str> for Text {
    fn from(value: &str) -> Self { Self::from(value.to_owned()) }
}

pub fn join(parts: &[&str]) -> Text {
    Text::from(parts.concat())
}

#[inline]
pub fn separated<T: std::borrow::Borrow<Text>>(parts: &[T], separator: &Text) -> Text {
    let Some((first, rest)) = parts.split_first() else { return Text::literal(""); };
    let first = first.borrow();
    if rest.is_empty() { return first.clone(); }
    let len = rest.iter().try_fold(first.len(), |n, part| {
        n.checked_add(separator.len())?.checked_add(part.borrow().len())
    }).unwrap_or_else(|| std::process::abort());
    let mut result = String::with_capacity(len);
    result.push_str(first);
    for part in rest {
        result.push_str(separator);
        result.push_str(part.borrow());
    }
    Text::from(result)
}

pub fn template(parts: fmt::Arguments<'_>) -> Text {
    Text::from(fmt::format(parts))
}

#[test]
fn growing_preserves_retained_text() {
    let mut text = Text::literal("λ");
    text.extend("😀");
    let previous = text.clone();
    text.extend(previous.as_str());
    for _ in 0..1000 { text.extend("π"); }
    let kept = text.clone();
    text.append(5);
    text.append(true);
    assert_eq!(text.as_str(), format!("{kept}5true"));
    text = previous.clone();
    text.extend(&kept[previous.len()..]);
    assert_eq!(previous.as_str(), "λ😀");
    assert_eq!(text.as_str(), format!("λ😀λ😀{}", "π".repeat(1000)));
}

impl Deref for Text {
    type Target = str;
    #[inline]
    fn deref(&self) -> &str { self.as_str() }
}
impl fmt::Display for Text {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { f.write_str(self) }
}
impl fmt::Debug for Text {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { fmt::Debug::fmt(self.as_str(), f) }
}
impl PartialEq for Text {
    #[inline]
    fn eq(&self, other: &Self) -> bool {
        let (a, b) = (self.as_str(), other.as_str());
        std::ptr::eq(a, b) || a == b
    }
}
impl Eq for Text {}
impl Ord for Text {
    #[inline]
    fn cmp(&self, other: &Self) -> Ordering { self.as_str().cmp(other.as_str()) }
}
impl PartialOrd for Text {
    #[inline]
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> { Some(self.cmp(other)) }
}
impl Hash for Text {
    #[inline]
    fn hash<H: Hasher>(&self, state: &mut H) { self.as_str().hash(state) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extend_preserves_other_owners() {
        let mut text = Text::literal("π");
        text.extend("!");
        let old = text.clone();
        text.extend(&old);
        assert_eq!(old.as_str(), "π!");
        assert_eq!(text, join(&["π", "!", "π!"]));
        assert_eq!(size_of::<Option<Text>>(), 3 * size_of::<usize>());
        assert_eq!(join(&[]), Text::literal(""));
    }
}

#[cfg(test)]
#[test]
fn integer_template() {
    for size in [0, 62, 63, 64, 65, 1000] {
        let start = "x".repeat(size);
        assert_eq!(template(format_args!("{start}π{}", u64::MAX)).as_str(), format!("{start}π{}", u64::MAX));
    }
    let word = Text::literal("π");
    assert_eq!(template(format_args!("{word} {} {}", i64::MIN, true)).as_str(), "π -9223372036854775808 true");
}

#[test]
fn decimal_boundaries() {
    assert_eq!(Text::integer(u128::MAX).as_str(), "340282366920938463463374607431768211455");
    for n in [i128::MIN, i64::MIN as i128, -10, -1, 0, 9, 10, 100, u64::MAX as i128] {
        assert_eq!(Text::integer(n).as_str(), n.to_string());
    }
}

#[test]
fn nested_part_keeps_only_its_selected_prefix_on_extension() {
    let mut source = Text::from("aπ😀bc");
    let outer = source.part(1..8);
    let mut inner = outer.part(2..6);
    assert_eq!(inner, Text::from("😀"));
    assert!(std::ptr::eq(inner.as_str(), &source[3..7]));
    assert_eq!(inner.part(0..0), Text::literal(""));
    let full = inner.part(0..inner.len());
    source.extend("!");
    inner.extend("π");
    assert_eq!(source.as_str(), "aπ😀bc!");
    assert_eq!(inner.as_str(), "😀π");
    assert_eq!(std::thread::spawn(move || full).join().unwrap().as_str(), "😀");
    assert_eq!(outer.as_str(), "π😀b");
}

#[test]
fn checked_ranges_share_the_source() {
    let source = Text::from("aπ😀bc");
    let outer = source.range(1..8);
    let inner = outer.range(2..6);
    assert!(std::ptr::eq(outer.as_str(), &source[1..8]));
    assert!(std::ptr::eq(inner.as_str(), &source[3..7]));
    assert_eq!(inner.range(4..4), Text::literal(""));
    assert_eq!(Text::literal("aπ").range(1..3).as_str(), "π");
    let refused = |bytes: Range<usize>| {
        let text = outer.clone();
        std::panic::catch_unwind(move || text.range(bytes)).is_err()
    };
    // Inside of a scalar, with an empty range too, outside of the part and in the wrong order.
    assert!(refused(1..6));
    assert!(refused(2..4));
    assert!(refused(1..1));
    assert!(refused(2..8));
    assert!(refused(8..8));
    assert!(refused(Range { start: 6, end: 2 }));
}

#[cfg(target_pointer_width = "64")]
#[test]
fn compact_end_does_not_wrap() {
    let last = u32::MAX as usize;
    assert_eq!(compact(&(last - 1..last)), Some(u32::MAX - 1..u32::MAX));
    assert_eq!(compact(&(last..last + 1)), None);
}

#[test]
fn retained_operations_share_selected_bytes() {
    use crate::{split, words};
    let input = Text::from("  π,λ  ");
    let trimmed = words::trim(&input);
    let parts = split::split(&trimmed, ',', "split").unwrap();
    assert!(std::ptr::eq(trimmed.as_str(), &input[2..7]));
    assert!(std::ptr::eq(parts[1].as_str(), &input[5..7]));
}
