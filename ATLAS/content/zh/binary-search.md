> 演示内容 · 用于展示知识档案的阅读方式，不代表个人学习记录。

## 两个相同的数

把 $4$ 插入列表 $[2,4,4,9]$，希望它排在原有的两个 $4$ 之前。问题可以改写成“第一个大于等于目标值的位置在哪里”。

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

### 边界怎么移动

列表按升序排列。左界之前的值都小于目标，右界开始的值都大于等于目标。中点恰好等于目标时，仍须向左寻找更早的位置，所以将右界移到中点。

这个例子最终返回下标 $1$，从零开始计数。若目标大于所有元素，结果等于列表长度，正好表示在末尾追加。
