'use client';

/**
 * /funding — verified funding records (table) + the Give Fund flow.
 *
 * Give Fund (authenticated):
 *   1. opens a payment form with the signed-in donor's identity read-only
 *      and an amount validated against the SSLCommerz bounds (10–500000 BDT)
 *   2. POST /api/v1/funding/payments/initiate → the API creates a unique
 *      transaction, asks SSLCommerz for a hosted session and returns its URL
 *   3. the browser is redirected to the SSLCommerz hosted checkout page
 *   4. SSLCommerz sends the user back to the API's success/fail/cancel
 *      callback, which RE-VALIDATES the payment server-side and then lands
 *      the user here with ?payment=… → success/failure/cancel feedback
 *
 * The API never trusts this page: nothing is recorded until the gateway's
 * validation API confirms the payment (funding.service.js).
 */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { FUNDING_API } from '@/lib/constants';
import { formatTaka } from '@/lib/chart-data';
import {
  MAX_FUND_AMOUNT,
  MIN_FUND_AMOUNT,
  toAmount,
  validateFundAmount,
} from '@/lib/funding-rules';
import { useFunding } from '@/lib/use-funding';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';

/** Post-payment banners — the API only ever sends VERIFIED outcomes here. */
const RESULT_MESSAGES = {
  success: {
    tone: 'success',
    title: 'Payment successful',
    testid: 'payment-success',
    body: 'Thank you! SSLCommerz verified your payment and your contribution has been recorded.',
  },
  failed: {
    tone: 'error',
    title: 'Payment failed',
    testid: 'payment-failed',
    body: 'The payment could not be completed. Nothing was charged and no funding was recorded.',
  },
  canceled: {
    tone: 'info',
    title: 'Payment canceled',
    testid: 'payment-canceled',
    body: 'You canceled at the gateway. Nothing was charged and no funding was recorded.',
  },
  invalid: {
    tone: 'error',
    title: 'Payment not verified',
    testid: 'payment-invalid',
    body: 'The payment could not be verified with SSLCommerz, so nothing was recorded. If you were charged, the gateway notification will reconcile it automatically.',
  },
};

/** Table date — "20 Dec 2026" (client-side only, after the fetch resolves). */
function formatDate(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function FundingClient() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { records, meta, loading, error, reload } = useFunding();
  const [result, setResult] = useState(null);
  const [showForm, setShowForm] = useState(false);

  // The API redirected here AFTER verifying the payment with SSLCommerz —
  // read the outcome from the URL (?payment=success|failed|canceled|invalid).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('payment');
    if (status && RESULT_MESSAGES[status]) {
      setResult({ status, tranId: params.get('tran_id') });
      reload(); // show the freshly recorded contribution right away
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleGiveFund() {
    if (authLoading) return;
    if (!user) {
      router.push('/login?next=/funding');
      return;
    }
    setShowForm(true);
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-12" data-testid="funding-page">
      {/* ── Payment outcome banner (set by the verified API redirect) ─────── */}
      {result && RESULT_MESSAGES[result.status] && (
        <div data-testid={RESULT_MESSAGES[result.status].testid} className="mb-6">
          <Alert
            tone={RESULT_MESSAGES[result.status].tone}
            title={RESULT_MESSAGES[result.status].title}
            onDismiss={() => setResult(null)}
          >
            <span>{RESULT_MESSAGES[result.status].body}</span>
            {result.tranId && (
              <div className="mt-1 font-mono text-xs opacity-70" data-testid="payment-result-tran">
                Transaction: {result.tranId}
              </div>
            )}
          </Alert>
        </div>
      )}

      {/* ── Header + total + Give Fund ────────────────────────────────────── */}
      <header className="rounded-3xl border border-base-300 bg-base-100 p-6 shadow-sm md:p-8">
        <span className="inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary">
          Verified giving
        </span>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Funding &amp; campaigns</h1>
        <p className="mt-2 max-w-2xl text-base-content/70">
          Support LifeDrop&apos;s work with a contribution. Payments run through the SSLCommerz
          hosted checkout (sandbox), and only payments verified by the gateway are recorded here.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-4">
          <div>
            <div className="text-2xl font-bold" data-testid="funding-total">
              {meta ? formatTaka(meta.totalAmount) : '—'}
            </div>
            <div className="text-xs text-base-content/60" data-testid="funding-count">
              {meta
                ? `raised from ${meta.total} verified payment${meta.total === 1 ? '' : 's'}`
                : 'loading verified total…'}
            </div>
          </div>
          <Button
            onClick={handleGiveFund}
            disabled={authLoading}
            data-testid="give-fund"
            className="rounded-full"
          >
            Give Fund
          </Button>
        </div>
      </header>

      {/* ── Funding table ─────────────────────────────────────────────────── */}
      <section className="mt-6" data-testid="funding-records">
        <h2 className="mb-3 text-lg font-semibold">Funding records</h2>

        {loading && <Spinner label="Loading funding records…" block />}

        {!loading && error && (
          <Alert tone="error" title="Could not load funding records">
            <div className="mt-1 flex items-center gap-3">
              <span>{error}</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={reload}>
                Retry
              </button>
            </div>
          </Alert>
        )}

        {!loading && !error && (
          <div className="overflow-x-auto rounded-box border border-base-300 bg-base-100 shadow-sm">
            <table className="table" data-testid="funding-table">
              <thead>
                <tr>
                  <th>Donor</th>
                  <th>Amount</th>
                  <th>Transaction ID</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.transactionId} data-testid="funding-row">
                    <td className="font-medium">{record.name}</td>
                    <td className="font-semibold">{formatTaka(record.amount)}</td>
                    <td className="font-mono text-xs">{record.transactionId}</td>
                    <td>{formatDate(record.date)}</td>
                    <td>
                      <span className="badge badge-success badge-sm" data-testid="funding-status">
                        {record.status === 'verified' ? 'Verified' : record.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {records.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-sm text-base-content/60"
                      data-testid="funding-empty"
                    >
                      No verified payments yet — be the first to give fund.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Give Fund form (authenticated) ───────────────────────────────── */}
      <GiveFundModal
        open={showForm}
        user={user}
        onClose={() => setShowForm(false)}
        onDone={() => {
          setShowForm(false);
          reload();
        }}
      />
    </div>
  );
}

/** Payment amount form → POST initiate → redirect to SSLCommerz checkout. */
function GiveFundModal({ open, user, onClose, onDone }) {
  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  function close() {
    if (submitting) return;
    setAmount('');
    setAmountError(null);
    setSubmitError(null);
    onClose();
  }

  async function handleSubmit() {
    const validationError = validateFundAmount(amount);
    setAmountError(validationError);
    setSubmitError(null);
    if (validationError) return;

    setSubmitting(true);
    try {
      const res = await api.post(`${FUNDING_API}/payments/initiate`, {
        amount: toAmount(amount),
      });
      const redirectUrl = res?.data?.redirectUrl;
      if (!redirectUrl) {
        throw new Error('The payment gateway did not return a checkout URL');
      }
      // Off to the SSLCommerz hosted checkout page — the result comes back
      // through the API's verified callback, never from this page.
      window.location.href = redirectUrl;
    } catch (err) {
      setSubmitError(err?.message || 'Could not start the payment');
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} title="Give fund" onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={submitting} data-testid="fund-cancel">
            Cancel
          </Button>
          <Button onClick={handleSubmit} loading={submitting} data-testid="fund-submit">
            Proceed to payment
          </Button>
        </>
      }
    >
      <p className="text-sm text-base-content/70">
        You will be redirected to the SSLCommerz secure checkout page (sandbox mode).
      </p>

      {/* Payer identity — read-only, straight from the signed-in session. */}
      <div className="mt-3 rounded-lg border border-base-300 bg-base-200/60 p-3" data-testid="fund-identity">
        <p className="text-xs font-semibold uppercase tracking-wider text-base-content/60">
          Donating as
        </p>
        <label htmlFor="fund-identity-name" className="mt-2 block text-xs text-base-content/60">
          Donor name
        </label>
        <input
          id="fund-identity-name"
          data-testid="fund-identity-name"
          type="text"
          readOnly
          value={user?.name || ''}
          className="mt-1 w-full rounded-md border border-base-300 bg-base-100 px-2 py-1.5 text-sm"
        />
        <label htmlFor="fund-identity-email" className="mt-2 block text-xs text-base-content/60">
          Donor email
        </label>
        <input
          id="fund-identity-email"
          data-testid="fund-identity-email"
          type="email"
          readOnly
          value={user?.email || ''}
          className="mt-1 w-full rounded-md border border-base-300 bg-base-100 px-2 py-1.5 text-sm"
        />
      </div>

      <label htmlFor="fund-amount" className="mt-3 block text-sm font-medium">
        Amount (BDT)
      </label>
      <input
        id="fund-amount"
        data-testid="fund-amount"
        type="number"
        inputMode="decimal"
        min={MIN_FUND_AMOUNT}
        max={MAX_FUND_AMOUNT}
        step="0.01"
        placeholder={`e.g. ${MIN_FUND_AMOUNT}`}
        value={amount}
        onChange={(event) => {
          setAmount(event.target.value);
          if (amountError) setAmountError(validateFundAmount(event.target.value));
        }}
        disabled={submitting}
        className="mt-1 w-full rounded-md border border-base-300 bg-base-100 px-3 py-2 text-sm"
      />
      {amountError && (
        <p className="mt-1 text-sm text-error" data-testid="fund-amount-error">
          {amountError}
        </p>
      )}
      <p className="mt-2 text-xs text-base-content/50">
        Minimum ৳{MIN_FUND_AMOUNT} · Maximum ৳{MAX_FUND_AMOUNT.toLocaleString('en-US')} ·
        Currency: BDT
      </p>

      {submitError && (
        <div className="mt-3" data-testid="fund-submit-error">
          <Alert tone="error" title="Could not start the payment">
            {submitError}
          </Alert>
        </div>
      )}
    </Modal>
  );
}
