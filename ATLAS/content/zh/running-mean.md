> 演示内容 · 用于展示知识档案的阅读方式，不代表个人学习记录。

## 只留两个数

假设读数逐个到来，读过一个就要丢掉一个。已经读过 $n$ 个数，均值为 $m$。第 $n+1$ 个读数是 $x$，更新只需要旧均值与新值之差：

$$
m_{\mathrm{new}}=m+\frac{x-m}{n+1}.
$$

```python
def running_means(values):
    mean = 0.0
    for count, value in enumerate(values, start=1):
        mean += (value - mean) / count
        yield mean
```

### 手算一遍

依次送入 $1,2,6$，程序给出 $1,1.5,3$。第一个数占全部权重，第三个数只把前一次的均值往自己方向拉了三分之一。空序列没有读数，程序也不会产生结果。浮点运算中的舍入会让实际计算略有偏差。
