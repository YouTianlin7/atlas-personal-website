After a flurry of buying, how much of the price change is still there a hundred trades later?

### Two clocks

I use high-frequency trade data to study order flow and price impact. One choice I want to understand is how to measure the passage of time. In a busy stretch, a hundred trades might take only a few seconds. In a quieter stretch, the same count could take much longer.

### Following the price

Imagine two bursts of buying with the same total volume. In one, almost all the volume arrives in a single trade. In the other, it arrives in many small trades. I’d like to mark the price just before each burst and follow it from the last trade in the burst.

I could draw each path twice, once against elapsed seconds and once against the number of trades. If the paths looked similar on only one clock, what would that tell me about trading activity?

### A check on the comparison

It would be easy to keep changing the length of the window until a pattern appeared. I’d like to fix the window on one set of days, then look for the same pattern on days I kept aside. I’m particularly curious about the quiet stretches.
