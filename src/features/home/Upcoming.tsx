import { router } from 'expo-router';
import { useState } from 'react';

import type { UpcomingPayment } from '@/domain/upcoming';

import { AmountRow } from '../shared/AmountRow';
import { formatDate, formatDay } from '../shared/today';
import { Button } from '../ui/Button';
import { Card, SectionTitle } from '../ui/Card';

/** FR-004: the movements below stay close. */
const SHOWN = 3;

function dateText({ date, status }: UpcomingPayment): string {
  if (status === 'today') return 'Today';
  // It can be from long ago, so it has its year.
  return status === 'overdue' ? `Overdue · ${formatDate(date)}` : formatDay(date);
}

function open({ source, id }: UpcomingPayment) {
  router.navigate({
    pathname: source === 'fixed' ? '/plan/fixed/[id]' : '/budgets/[id]',
    params: { id: String(id) },
  });
}

/** R29: what I have to pay in the next days, already in order. Nothing without payments. */
export function Upcoming({ payments }: { payments: readonly UpcomingPayment[] }) {
  const [showAll, setShowAll] = useState(false);
  if (payments.length === 0) return null;
  return (
    <>
      <SectionTitle title="Upcoming payments" />
      <Card rows>
        {(showAll ? payments : payments.slice(0, SHOWN)).map((payment) => (
          <AmountRow
            key={`${payment.source}-${payment.id}`}
            icon={payment.source === 'fixed' ? 'repeat' : 'gift'}
            tint={payment.source === 'fixed' ? 'expense' : 'budget'}
            title={payment.name}
            detail={dateText(payment)}
            urgent={payment.status === 'overdue'}
            amountCents={payment.amountCents}
            onPress={() => open(payment)}
          />
        ))}
        {payments.length > SHOWN ? (
          <Button
            kind="quiet"
            title={showAll ? 'Show fewer' : `Show all ${payments.length}`}
            onPress={() => setShowAll(!showAll)}
          />
        ) : null}
      </Card>
    </>
  );
}
