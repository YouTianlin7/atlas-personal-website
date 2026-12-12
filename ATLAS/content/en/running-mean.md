> Demonstration content · This sample illustrates archive reading and is not a personal study record.

## Keeping two numbers

A stream of readings arrives one value at a time. Suppose the first $n$ readings have mean $m$. The distance from the next reading $x$ to the old mean determines the update:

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

### Trace a short stream

Feed the loop $1,2,6$. It yields $1,1.5,3$. The third reading moves the old mean one third of the way toward itself. An empty stream yields nothing. Only a count and the current mean are retained between readings. With floating-point inputs, the arithmetic is subject to rounding.
