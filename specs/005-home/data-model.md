# Data Model: F5 · Home

No schema changes and nothing new stored.

## Derived, never stored

| What              | From                                                                        | Rule    |
| ----------------- | --------------------------------------------------------------------------- | ------- |
| Balance           | all the movements                                                           | R1      |
| Can spend         | free balance − pending savings; before the first salary nothing is pending  | R6      |
| Still to save     | goal, moves to and from savings, and "Done"                                 | R11     |
| Overspent         | can spend is below 0                                                        | R6      |
| Salary too low    | the amount of the cycle's salary is below its `fixedReservedCents`          | R24     |
| Rows of the cycle | the rows of the list dated on or after the `startDate` of the current cycle | R2, R15 |
