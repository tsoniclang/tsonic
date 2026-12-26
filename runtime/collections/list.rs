// Storage exhaustion is terminal. Check even zero-sized elements and native lists.
pub fn count(length: usize) -> u32 {
    u32::try_from(length).unwrap_or_else(|_| std::process::abort())
}

pub fn reserve<T>(items: &mut Vec<T>, total: u32) {
    if items.capacity() < total as usize {
        items.try_reserve(total as usize - items.len()).unwrap_or_else(|_| std::process::abort());
    }
}

fn grow<T>(items: &mut Vec<T>, extra: usize) {
    let needed = items.len().checked_add(extra).unwrap_or_else(|| std::process::abort());
    reserve(items, count(needed));
}

pub fn add<T>(items: &mut Vec<T>, item: T) {
    grow(items, 1);
    items.push(item);
}

// Core checks the insertion point before the value is consumed.
pub fn insert<T>(items: &mut Vec<T>, index: u32, item: T) {
    grow(items, 1);
    items.insert(index as usize, item);
}

pub fn append_copies<T: Clone>(items: &mut Vec<T>, values: &[T]) {
    grow(items, values.len());
    items.extend_from_slice(values);
}

pub fn append_all<T>(items: &mut Vec<T>, mut values: Vec<T>) {
    grow(items, values.len());
    items.append(&mut values);
}

pub fn append_array<T, const N: usize>(items: &mut Vec<T>, values: [T; N]) {
    grow(items, N);
    items.extend(values);
}

pub fn resize<T: Clone>(items: &mut Vec<T>, length: u32, value: &T) {
    reserve(items, length);
    items.resize_with(length as usize, || value.clone());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn total_reserve_and_moves() {
        let mut v = vec![1, 2];
        reserve(&mut v, 8);
        let address = v.as_ptr();
        append_array(&mut v, [3, 4]);
        append_all(&mut v, vec![5]);
        append_copies(&mut v, &[6, 7]);
        add(&mut v, 8);
        assert_eq!(v.as_ptr(), address);
        assert_eq!(v, [1, 2, 3, 4, 5, 6, 7, 8]);
    }
}

// A loan of the vector header does not borrow the range of live elements.
#[allow(clippy::ptr_arg)]
pub fn length<T>(items: &Vec<T>) -> u32 { count(items.len()) }
