/** Only for tests: the whole app, with its real routes, and how to use it. */
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import * as Tabs from '@/app/(tabs)/_layout';
import * as Home from '@/app/(tabs)/index';
import * as Movements from '@/app/(tabs)/movements';
import * as Plan from '@/app/(tabs)/plan';
import * as Pockets from '@/app/(tabs)/pockets';
import * as RootLayout from '@/app/_layout';
import * as EditBudget from '@/app/budgets/[id]/edit';
import * as Budget from '@/app/budgets/[id]/index';
import * as PayBudget from '@/app/budgets/[id]/pay';
import * as EditBudgetPayment from '@/app/budgets/[id]/payment';
import * as NewBudget from '@/app/budgets/new';
import * as EditMovement from '@/app/movements/[id]';
import * as NewMovement from '@/app/movements/new';
import * as EditPayment from '@/app/movements/payment/[id]';
import * as Opening from '@/app/opening';
import * as EditFixedCost from '@/app/plan/fixed/[id]';
import * as NewFixedCost from '@/app/plan/fixed/new';
import * as EditPocket from '@/app/savings/[id]/edit';
import * as Pocket from '@/app/savings/[id]/index';
import * as Move from '@/app/savings/[id]/move';
import * as NewPocket from '@/app/savings/new';
import * as Settings from '@/app/settings';
import * as Setup from '@/app/setup';

const ROUTES = {
  _layout: RootLayout,
  '(tabs)/_layout': Tabs,
  '(tabs)/index': Home,
  '(tabs)/movements': Movements,
  '(tabs)/pockets': Pockets,
  '(tabs)/plan': Plan,
  'movements/new': NewMovement,
  'movements/[id]': EditMovement,
  'movements/payment/[id]': EditPayment,
  'plan/fixed/new': NewFixedCost,
  'plan/fixed/[id]': EditFixedCost,
  'budgets/new': NewBudget,
  'budgets/[id]/index': Budget,
  'budgets/[id]/edit': EditBudget,
  'budgets/[id]/pay': PayBudget,
  'budgets/[id]/payment': EditBudgetPayment,
  'savings/new': NewPocket,
  'savings/[id]/index': Pocket,
  'savings/[id]/edit': EditPocket,
  'savings/[id]/move': Move,
  opening: Opening,
  settings: Settings,
  setup: Setup,
};

export const openApp = (initialUrl = '/') => renderRouter(ROUTES as never, { initialUrl });

export const press = async (name: string | RegExp, role = 'button') =>
  fireEvent.press(await screen.findByRole(role as 'button', { name }));

export const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);

/** Presses a button of the question that is open, and waits for what it does. */
export async function answer(name: string) {
  const dialog = within(await screen.findByTestId('dialog'));
  await act(async () => {
    fireEvent.press(dialog.getByRole('button', { name }));
  });
}
