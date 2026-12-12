> Demonstration content · This sample illustrates archive reading and is not a personal study record.

## Finding the first equal value

Imagine inserting $4$ into $[2,4,4,9]$ ahead of the existing copies. The insertion index is the first position whose value is at least the target. An ascending sequence lets us discard half the remaining interval at each step.

```python
def lower_bound(values, target):
    left, right = 0, len(values)
    while left < right:
        middle = (left + right) // 2
        if values[middle] < target:
            left = middle + 1
        else:
            right = middle
    return left
```

### What the boundaries mean

Every value before the left boundary is smaller than the target. All values from the right boundary onward are at least the target. When the middle value matches, moving the right boundary preserves the possibility of an earlier match.

The example returns index $1$, counting from zero. A target greater than every element lands at the length of the sequence, the position for appending a new entry.
