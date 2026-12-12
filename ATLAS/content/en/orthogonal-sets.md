## Overview

> Demonstration content · A sample of mathematical hierarchy, formulas and connections.

Pairwise perpendicular nonzero vectors carry components that can be recovered independently. Coordinate axes are a familiar example, but both directions can be rotated together.

## Definition and conditions

In a real inner-product space, $u_1,\ldots,u_k$ form an orthogonal set when $\langle u_i,u_j\rangle=0$ for $i\ne j$. If every vector also has norm one, the set is orthonormal.

A set of **nonzero** orthogonal vectors is linearly independent. The nonzero condition matters.

## Why independence follows

Suppose $\sum_{i=1}^{k}c_i u_i=0$. Take the inner product with $u_j$. All cross terms vanish:

$$
c_j\langle u_j,u_j\rangle = 0.
$$

Since $u_j\ne0$, its squared norm is positive and $c_j=0$. Apply this to every $j$.

## Example

The vectors $u_1=(1,1)$ and $u_2=(1,-1)$ are orthogonal and each has length $\sqrt2$. Dividing both by $\sqrt2$ yields an orthonormal basis. The vector $(2,0)$ equals $u_1+u_2$.

## Personal notes and connections

Personal questions and study records have not been filled in. Continue to Orthogonal Projection to use these directions to find a nearest point.
