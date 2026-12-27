# Research: F9 · Budgets

- **Decision**: no table for budget payments. The movements of a payment have the id of their budget, and the payment is read from them. **Why**: there is at most one per budget, and nothing about it needs to outlive its movements. **Alternatives**: a table like `fixed_payments`, which exists because a deleted payment must not be recorded again and because each one competes for the money set aside. Neither happens here.
- **Decision**: a budget has a single transfer that sets its money aside, and changing the amount rewrites it. **Why**: the budget's amount is then always that transfer, also after paying. The list shows one row instead of a trail of small moves, and transfers do not count in the pace or the statistics. **Alternatives**: one more transfer for each change.
- **Decision**: correcting a payment deletes its movements and writes them again. **Why**: it is the only way that gives the same result as recording it right from the start, in every case (one, two or three movements).
- **Decision**: the limit is current amount + free balance. **Why**: raising a budget can use what it already holds. Lowering it is always possible, even with the free balance below 0.
- **Decision**: `/savings` becomes `/pockets`; the routes of one savings pocket stay. **Why**: only the list screen changes its meaning.
