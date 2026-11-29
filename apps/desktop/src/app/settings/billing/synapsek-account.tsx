import { useStore } from '@nanostores/react'
import { useEffect, useRef, useState } from 'react'

import { setupCopy } from '@/components/onboarding/setup-copy'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { $activeConnectionId } from '@/store/connections'
import { setMainModelAssignment } from '@/store/model-assignment'
import { captureOnboardingScope } from '@/store/onboarding-scope'
import { $settingsScopeProfile } from '@/store/settings-scope'

import type { SynapsekAccountView } from '../../../../electron/synapsek-account-types'

import { billingCopy } from './billing-copy'
import { accountCopy } from './synapsek-account-copy'
import { costCopy } from './synapsek-cost-copy'
import { developerCopy } from './synapsek-developer-copy'
import { synapsekStartCopy } from './synapsek-start-copy'
import { usageCopy } from './synapsek-usage-copy'

const messages: Record<string, string> = {
  not_available: 'Synapsek desktop sign-in is not enabled on this server yet.',
  secure_storage_unavailable: 'Enable your operating system credential store to sign in securely.',
  stored_session_unavailable:
    'The saved session cannot be opened. Unlock your operating system credential store and retry.',
  reauthentication_required: 'Your session needs attention. Retry sign-out when the service is available.',
  sign_out_before_switching: 'A saved account session is blocking sign-in. Choose Sign out before reconnecting.',
  revocation_incomplete: 'Device revocation has not fully completed. Retry sign-out.',
  callback_unavailable: 'The sign-in callback port is unavailable. Close another sign-in attempt and retry.',
  service_unavailable: 'Synapsek could not complete the account request. Retry, or sign out before reconnecting.',
  session_binding_required: 'This device needs fresh account consent. Sign out, then sign in again.',
  invalid_response: 'The account service returned an unexpected response. Retry without removing your saved session.',
  invalid_account_response: 'The account details could not be read. Retry without removing your saved session.',
  forbidden: 'This window could not access the account service. Restart Hebri and retry.',
  account_mismatch: 'The account changed in another window. Refresh before signing out.',
  credential_save_failed:
    'The refreshed session could not be saved. Unlock your credential store and retry. If you restarted Hebri, revoke this device from your Synapsek account before reconnecting.'
}

export function SynapsekAccountSettings({
  onMainModelChanged
}: {
  onMainModelChanged?: (provider: string, model: string) => void
}) {
  const profile = useStore($settingsScopeProfile)
  const connectionId = useStore($activeConnectionId)
  const scopeKey = `${connectionId}:${profile}`
  const currentScope = useRef(scopeKey)
  currentScope.current = scopeKey
  const [readyScope, setReadyScope] = useState<string | null>(null)
  const { locale } = useI18n()
  const copy = accountCopy[locale]
  const start = synapsekStartCopy[locale]
  const setup = setupCopy[locale]
  const usageText = usageCopy[locale]
  const billingText = billingCopy[locale]
  const developerText = developerCopy[locale]
  const [view, setView] = useState<SynapsekAccountView>({ state: 'signed_out' })
  const cost = locale === 'it' ? costCopy.it : costCopy.en
  const paymentBased = !view.account?.developerAccess && Boolean(view.account?.billing.personalPricingRevision || view.account?.usage?.modelSpend)
  const modelSpend = view.account?.usage?.modelSpend
  const [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const bridge = window.hermesDesktop?.synapsekAccount
  useEffect(() => {
    let alive = true

    if (bridge) {
      void bridge('status')
        .then(result => {
          if (!alive) {
            return
          }

          if (result.ok && result.value) {
            setAvailable(true)
            setView(result.value)
            setError(result.value.error || '')
          } else if (!result.ok) {
            setAvailable(true)
            setError(result.code)
          }
        })
        .catch(() => {
          if (alive) {
            setAvailable(true)
            setError('account_operation_failed')
          }
        })
    }

    return () => {
      alive = false
    }
  }, [bridge])

  if (!bridge) {
    return null
  }
  if (!available) {
    return (
      <section aria-busy="true" aria-label={copy.title} className="space-y-4 p-6">
        <h2 className="font-semibold">{copy.title}</h2>
        <p className="text-sm text-muted-foreground" role="status">{copy.working}</p>
      </section>
    )
  }

  async function selectSynapsek() {
    const scope = captureOnboardingScope({ connectionId, profile })
    const owner = scopeKey
    await setMainModelAssignment({ provider: 'synapsek', model: 'synapsek-auto' }, scope)

    if (currentScope.current === owner) {
      onMainModelChanged?.('synapsek', 'synapsek-auto')
      setReadyScope(owner)
    }
  }

  async function activateAccount() {
    setBusy(true)
    setError('')
    setReadyScope(null)

    try {
      await selectSynapsek()
    } catch {
      setError('model_selection_failed')
    } finally {
      setBusy(false)
    }
  }

  async function run(
    operation: 'status' | 'signIn' | 'signOut' | 'openBilling' | 'openCredits' | 'openSignup' | 'forgetLocal'
  ) {
    setBusy(true)
    setReadyScope(null)

    try {
      const expectedUserId = view.account?.userId || view.recoveryUserId
      if (operation === 'signOut' && !expectedUserId) {
        setError('account_mismatch')
        return
      }
      const result =
        operation === 'signOut' || operation === 'forgetLocal'
          ? await bridge!(operation, { expectedUserId: expectedUserId || null })
          : await bridge!(operation)

      if (!result.ok && result.code === 'not_available') {
        setError(result.code)
      } else if (!result.ok) {
        setError(result.code)
      } else if (result.value) {
        setError(result.value.error || '')
        setView(result.value)
      }
    } catch {
      setError('account_operation_failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label={copy.title} className="space-y-6">
      <h2 className="font-semibold">{copy.title}</h2>
      <p className="text-sm text-muted-foreground">{copy.introduction}</p>
      {view.state !== 'signed_in' && (
        <div className="space-y-3">
          <p className="text-sm">{start.benefit}</p>
          <p className="text-sm text-muted-foreground">{start.steps}</p>
          <Button disabled={busy} onClick={() => void run('openSignup')}>
            {start.create}
          </Button>
          <p className="text-sm text-muted-foreground">{start.choice}</p>
        </div>
      )}
      {view.state === 'signed_in' && view.account?.managedInferenceEnabled && (
        <div className="space-y-2">
          <Button disabled={busy} onClick={() => void activateAccount()}>
            {setup.useAccount}
          </Button>
          {readyScope === scopeKey && (
            <p className="text-sm text-muted-foreground" role="status">
              {setup.ready}
            </p>
          )}
        </div>
      )}
      {view.account && (
        <div className="space-y-3">
          <p className="break-all text-sm text-muted-foreground">{view.account.email}</p>
          <dl className="grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">{billingText.plan}</dt>
              <dd className="mt-1 text-2xl font-semibold capitalize">
                {view.account.developerAccess
                  ? developerText.plan
                  : view.account.billing.sku || view.account.billing.plan}
              </dd>
              <dd className="text-sm text-muted-foreground">{view.account.billing.status}</dd>
            </div>
            {!paymentBased && <div>
              <dt className="text-sm text-muted-foreground">{copy.credits}</dt>
              <dd className="mt-1 text-2xl font-semibold">
                {view.account.developerAccess
                  ? developerText.quota
                  : view.account.billing.includedMonthlyCredits.toLocaleString(locale)}
              </dd>
            </div>}
          </dl>
          {!view.account.developerAccess &&
            view.account.billing.accessSource === 'admin' &&
            view.account.billing.includedMonthlyCredits === 0 && (
              <p className="text-sm text-muted-foreground">{billingText.managed}</p>
            )}
        </div>
      )}
      {paymentBased && (
        <div className="space-y-3">
          <dl>
            <dt className="text-sm text-muted-foreground">{cost.available}</dt>
            <dd className="mt-1 text-2xl font-semibold" role="status">
              {modelSpend
                ? new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', currencyDisplay: 'code', minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(modelSpend.availableUsd)
                : billingText.unavailable}
            </dd>
          </dl>
          <p className="text-sm text-muted-foreground">{cost.detail}</p>
          <p className="text-sm text-muted-foreground">{cost.topups}</p>
        </div>
      )}
      {!paymentBased && view.account?.usage && (
        <dl className="grid gap-5 text-sm sm:grid-cols-2">
          {(
            [
              ['remaining', 'remainingIncludedCredits'],
              ['held', 'reservedIncludedCredits'],
              ['purchased', 'purchasedAvailableCredits'],
              ['tokens', 'monthTokens'],
              ['debt', 'debtCredits']
            ] as const
          ).map(([label, key]) => (
            <div key={key}>
              <dt className="text-muted-foreground">{usageText[label]}</dt>
              <dd className="mt-1 text-xl font-semibold">{view.account!.usage![key].toLocaleString(locale)}</dd>
            </div>
          ))}
        </dl>
      )}
      {!paymentBased && view.account && !view.account.usage && (
        <p className="text-sm text-muted-foreground" role="status">
          {billingText.unavailable}
        </p>
      )}
      {view.account && (
        <p className="text-sm text-muted-foreground">
          {view.account.managedInferenceEnabled
            ? view.account.developerAccess
              ? developerText.usage
              : paymentBased ? cost.enabled : usageText.enabled
            : billingText.disabled}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => void run('openBilling')}>
          {billingText.manage}
        </Button>
        <Button disabled={busy} onClick={() => void run('openCredits')} variant="outline">
          {paymentBased ? cost.buy : billingText.buy}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{paymentBased ? cost.website : billingText.website}</p>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error === 'model_selection_failed'
            ? setup.failed
            : error === 'not_available'
              ? copy.unavailable
              : locale === 'en'
                ? messages[error] || copy.error
                : copy.error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy || error === 'not_available'}
          onClick={() => void run(view.state === 'signed_in' ? 'signOut' : 'signIn')}
        >
          {busy ? copy.working : view.state === 'signed_in' ? copy.signOut : copy.signIn}
        </Button>
        <Button disabled={busy} onClick={() => void run('status')} variant="outline">
          {copy.refresh}
        </Button>
        {error && error !== 'not_available' && view.state !== 'signed_in' && (
          <Button disabled={busy || !view.recoveryUserId} onClick={() => void run('signOut')} variant="outline">
            {copy.signOut}
          </Button>
        )}
        {error && error !== 'not_available' && (
          <Button disabled={busy} onClick={() => void run('forgetLocal')} variant="outline">
            {copy.remove}
          </Button>
        )}
      </div>
      {error && error !== 'not_available' && <p className="text-sm text-muted-foreground">{copy.removeNotice}</p>}
    </section>
  )
}
