# Quickstart: check F9 · Budgets

## Automated

```bash
npm run lint && npm run typecheck && npm test
```

## On the phone or the simulator

Run `npm start` and open the app with your data:

| #   | Do this                                                 | Expect                                                                     |
| --- | ------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | "Pockets" → "New budget" → a name and 60 €              | It is in the list, and can spend goes down 60 €                            |
| 2   | Try to create one higher than your free balance         | It is not saved, and the app says how much you can set aside               |
| 3   | Open it, "Edit", 80 €                                   | Can spend goes down 20 € more                                              |
| 4   | Open it, "Pay", 70 € and a category                     | Can spend goes up 10 €, and the budget leaves the list                     |
| 5   | Tap that payment in the movements and change it to 90 € | One row of 90 €, and can spend goes down 20 €                              |
| 6   | Delete it                                               | The app says that the budget opens again. It is back in the list with 80 € |
| 7   | Open it, "Cancel budget"                                | The app asks to confirm, and can spend is the one of the start             |
