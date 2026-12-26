// A static str, or a counted allocation containing the header and UTF-8 bytes.
use std::alloc::{Layout, alloc, dealloc, handle_alloc_error};
use std::cmp::Ordering;
use std::fmt;
use std::hash::{Hash, Hasher};
use std::ops::Deref;
use std::ptr::{self, NonNull};
use std::sync::atomic::{AtomicUsize, Ordering::{Acquire, Release, Relaxed}, fence};

struct Head {
    owners: AtomicUsize,
    capacity: usize,
}

pub struct Text {
    bytes: NonNull<u8>,
    len: usize,
    head: Option<NonNull<Head>>,
}

// Only the last owner can write, and only through &mut Text. Literals never change.
unsafe impl Send for Text {}
unsafe impl Sync for Text {}

fn layout(capacity: usize) -> Layout {
    let size = capacity.checked_add(size_of::<Head>()).unwrap_or_else(|| std::process::abort());
    Layout::from_size_align(size, align_of::<Head>()).unwrap_or_else(|_| std::process::abort())
}

impl Text {
    #[inline]
    pub const fn literal(value: &'static str) -> Self {
        Self { bytes: NonNull::from_ref(value).cast(), len: value.len(), head: None }
    }

    // A single integer interpolation needs neither a measurement pass
    // nor an intermediate string. All language integers fit in i128.
    #[inline]
    pub fn integer(value: impl Into<i128>) -> Self {
        let value = value.into();
        let Ok(mut n) = u64::try_from(value.unsigned_abs()) else {
            return template(format_args!("{value}"));
        };
        let digits = n.checked_ilog10().unwrap_or(0) as usize + 1;
        let size = digits + usize::from(value < 0);
        let mut text = Self::allocate(size);
        // This fresh allocation has exactly size writable bytes. Each
        // iteration initializes one ASCII digit, then the optional sign
        // completes the UTF-8 prefix before len becomes visible.
        unsafe {
            for i in (size - digits..size).rev() {
                text.bytes.as_ptr().add(i).write(b'0' + (n % 10) as u8);
                n /= 10;
            }
            if value < 0 { text.bytes.as_ptr().write(b'-'); }
        }
        text.len = size;
        text
    }

    fn allocate(capacity: usize) -> Self {
        if capacity == 0 { return Self::literal(""); }
        let layout = layout(capacity);
        // The header is aligned and followed by capacity bytes in this allocation.
        unsafe {
            let head = NonNull::new(alloc(layout).cast::<Head>())
                .unwrap_or_else(|| handle_alloc_error(layout));
            head.as_ptr().write(Head { owners: AtomicUsize::new(1), capacity });
            Self { bytes: head.add(1).cast(), len: 0, head: Some(head) }
        }
    }

    #[inline]
    pub fn as_str(&self) -> &str {
        // The initialized prefix consists exclusively of complete strings.
        unsafe { str::from_utf8_unchecked(std::slice::from_raw_parts(self.bytes.as_ptr(), self.len)) }
    }

    #[inline]
    fn writable(&self, needed: usize) -> bool {
        let Some(head) = self.head else { return false };
        // A live handle protects this header. Acquire pairs with the other owners' releases.
        let head = unsafe { head.as_ref() };
        head.capacity >= needed && head.owners.load(Acquire) == 1
    }

    // Caller holds the only owner and has reserved the entire suffix.
    #[inline]
    unsafe fn append(&mut self, part: &str) {
        if part.is_empty() { return; }
        unsafe { ptr::copy_nonoverlapping(part.as_ptr(), self.bytes.as_ptr().add(self.len), part.len()) };
        self.len += part.len();
    }

    #[inline]
    pub fn extend(&mut self, part: &str) {
        if part.is_empty() { return; }
        let needed = self.len.checked_add(part.len()).unwrap_or_else(|| std::process::abort());
        if !self.writable(needed) { self.grow(needed); }
        // A second owner, including an aliased suffix, forces a fresh allocation.
        unsafe { self.append(part) };
    }

    #[cold]
    fn grow(&mut self, needed: usize) {
        let capacity = needed.max(self.len.saturating_mul(2));
        if let Some(head) = self.head {
            // Acquire observes the releases of all other handles. Only the
            // sole owner can move the block, and no suffix borrows from it.
            unsafe {
                if head.as_ref().owners.load(Acquire) == 1 {
                    let old = layout(head.as_ref().capacity);
                    let new = layout(capacity);
                    let raw = std::alloc::realloc(head.as_ptr().cast(), old, new.size());
                    let mut moved = NonNull::new(raw.cast::<Head>())
                        .unwrap_or_else(|| handle_alloc_error(new));
                    moved.as_mut().capacity = capacity;
                    self.head = Some(moved);
                    self.bytes = moved.add(1).cast();
                    return;
                }
            }
        }
        let mut next = Self::allocate(capacity);
        // Fresh allocation, separate from both inputs.
        unsafe { next.append(self.as_str()) };
        *self = next;
    }
}

pub fn join(parts: &[&str]) -> Text {
    let len = parts.iter().try_fold(0usize, |n, s| n.checked_add(s.len()))
        .unwrap_or_else(|| std::process::abort());
    let mut result = Text::allocate(len);
    for part in parts {
        // The sum above reserves all parts in an independent allocation.
        unsafe { result.append(part) };
    }
    result
}

#[inline]
pub fn separated<T: std::borrow::Borrow<Text>>(parts: &[T], separator: &Text) -> Text {
    let Some((first, rest)) = parts.split_first() else { return Text::literal(""); };
    let first = first.borrow();
    if rest.is_empty() { return first.clone(); }
    let len = rest.iter().try_fold(first.len(), |n, part| {
        n.checked_add(separator.len())?.checked_add(part.borrow().len())
    }).unwrap_or_else(|| std::process::abort());
    let mut result = Text::allocate(len);
    // The inputs stay immutable and the allocation holds exactly the checked sum.
    unsafe {
        result.append(first);
        for part in rest {
            result.append(separator);
            result.append(part.borrow());
        }
    }
    result
}

#[test]
fn growing_preserves_retained_text() {
    let mut text = Text::literal("λ");
    text.extend("😀");
    let previous = text.clone();
    text.extend(previous.as_str());
    for _ in 0..1000 { text.extend("π"); }
    assert_eq!(previous.as_str(), "λ😀");
    assert_eq!(text.as_str(), format!("λ😀λ😀{}", "π".repeat(1000)));
}

impl From<&str> for Text {
    fn from(value: &str) -> Self { join(&[value]) }
}

impl Clone for Text {
    #[inline]
    fn clone(&self) -> Self {
        if let Some(head) = self.head {
            // This handle keeps the allocation alive while the new owner joins it.
            if unsafe { head.as_ref() }.owners.fetch_add(1, Relaxed) >= isize::MAX as usize {
                std::process::abort();
            }
        }
        Self { bytes: self.bytes, len: self.len, head: self.head }
    }
}

impl Drop for Text {
    #[inline]
    fn drop(&mut self) {
        let Some(head) = self.head else { return };
        // Only the last owner deallocates, after all accesses by earlier owners.
        unsafe {
            if head.as_ref().owners.fetch_sub(1, Release) != 1 { return; }
            fence(Acquire);
            let layout = layout(head.as_ref().capacity);
            dealloc(head.as_ptr().cast(), layout);
        }
    }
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
        self.len == other.len && (self.bytes == other.bytes || self.as_str() == other.as_str())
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

// Capture short templates, including every integer spelling, while measuring.
// Longer ones replay only the pure formatting of already evaluated arguments.
struct Measure {
    bytes: [u8; 64],
    len: usize,
}

impl fmt::Write for Measure {
    fn write_str(&mut self, value: &str) -> fmt::Result {
        let end = self.len.checked_add(value.len()).ok_or(fmt::Error)?;
        if end <= self.bytes.len() {
            self.bytes[self.len..end].copy_from_slice(value.as_bytes());
        }
        self.len = end;
        Ok(())
    }
}

struct Buffer(Text);

impl fmt::Write for Buffer {
    fn write_str(&mut self, value: &str) -> fmt::Result {
        let needed = self.0.len.checked_add(value.len()).ok_or(fmt::Error)?;
        if !value.is_empty() && !self.0.writable(needed) { return Err(fmt::Error); }
        // The buffer is private and cannot be one of the arguments.
        unsafe { self.0.append(value) };
        Ok(())
    }
}

pub fn template(parts: fmt::Arguments<'_>) -> Text {
    let mut length = Measure { bytes: [0; 64], len: 0 };
    fmt::write(&mut length, parts).unwrap_or_else(|_| std::process::abort());
    if length.len <= length.bytes.len() {
        return Text::from(str::from_utf8(&length.bytes[..length.len]).unwrap());
    }
    let mut buffer = Buffer(Text::allocate(length.len));
    fmt::write(&mut buffer, parts).unwrap_or_else(|_| std::process::abort());
    buffer.0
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
    for n in [i128::MIN, i64::MIN as i128, -10, -1, 0, 9, 10, 100, u64::MAX as i128] {
        assert_eq!(Text::integer(n).as_str(), n.to_string());
    }
}
