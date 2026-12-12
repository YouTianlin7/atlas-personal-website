## Overview

> Demonstration content · This note demonstrates concept, derivation and calculation layouts. It is not a personal study record.

The shortest path from a point to a line is perpendicular to that line. Orthogonal projection extends this idea to subspaces: a vector splits into a component inside the subspace and a residual perpendicular to the whole subspace.

## Definition and conditions

Let $V$ be a finite-dimensional subspace of a real inner-product space. The orthogonal projection of $p$ onto $V$ is the unique $q\in V$ satisfying $p-q\perp V$. Perpendicular to a subspace means having zero inner product with **every** vector in it.

If a nonzero vector $u$ spans $V$, then

$$
\operatorname{proj}_{V}p=\frac{\langle p,u\rangle}{\langle u,u\rangle}u.
$$

The denominator requires $u\ne0$. Given an orthonormal basis $e_1,\ldots,e_k$, the formula becomes $\operatorname{proj}_V p=\sum_i\langle p,e_i\rangle e_i$.

## Derivation: the perpendicular residual

Write $q=cu$. Requiring $p-cu$ to be perpendicular to $u$ gives

$$
0=\langle p-cu,u\rangle=\langle p,u\rangle-c\langle u,u\rangle.
$$

Solving for $c$ yields the projection formula. For any $v\in V$, the residual $p-q$ is perpendicular to $q-v$, so

$$
\|p-v\|^2=\|p-q\|^2+\|q-v\|^2\geq\|p-q\|^2.
$$

Equality holds only for $v=q$, making $q$ the unique nearest point.

## Example: dropping a perpendicular

Take $p=(2,0)$ and the line $y=x$. A direction for the line is $u=(1,1)$, giving

$$
q=\frac{p\cdot u}{u\cdot u}u=\frac{2}{2}(1,1)=(1,1).
$$

| Check | Calculation | Conclusion |
| --- | --- | --- |
| Membership | $q=(1,1)$ satisfies $y=x$ | The foot lies on the line |
| Orthogonality | $(1,-1)\cdot(1,1)=0$ | No residual along the line |
| Repeat projection | $\operatorname{proj}_Vq=q$ | Projection is idempotent |

Replacing the direction by $(3,3)$ gives the same answer. Projection depends on the subspace, not the length of the vector used to describe it.

## Connection to least squares

For a full-column-rank matrix $A$, least squares makes $b-A\hat x$ perpendicular to every column of $A$: $A^\mathsf{T}(b-A\hat x)=0$. The nearest-point problem becomes a best-fit problem. If the columns are dependent, the projected point is still unique, while the parameter vector need not be.

## Personal notes

Not filled in. This space is available for overlooked conditions, personal diagrams and unresolved questions.

## Connections

Inner Products, Orthogonal Sets and Orthogonality provide prerequisites. Least Squares is an application. The side index opens the same note text and preserves the source of a visit.
