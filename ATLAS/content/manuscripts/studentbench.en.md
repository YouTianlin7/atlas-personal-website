If I could ask one more student about a problem, could their answer change how I allocate tutoring time?

### A classroom example

In StudentBench I study how to allocate AI resources in education. Imagine a class with a limited number of AI tutoring sessions. I have to decide whether to reserve a session for a particular problem. Suppose I do so if at least ten students need help with it.

### What the sample leaves open

For a class of $N$ students, suppose I ask $n$ different students and $k$ need help. I can put two bounds on the total number $K$ who need help.

$$
k \leq K \leq k + (N-n)
$$

If nine need help and two students remain, the total could be nine, ten or eleven. A “yes” from the next student settles the decision. A “no” leaves it open.

### When to keep asking

With a fixed number of questions to spend across several problems, I want to compare two plans. I could set the sample sizes in advance or let earlier answers guide the next question. Under which distribution of needs would each plan make its most costly mistakes? That is where I want to start comparing their worst-case risks.
