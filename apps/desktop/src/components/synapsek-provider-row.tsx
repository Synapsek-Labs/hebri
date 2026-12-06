import { synapsekStartCopy } from '@/app/settings/billing/synapsek-start-copy'
import { RowButton } from '@/components/ui/row-button'
import { useI18n } from '@/i18n'
import { ChevronRight } from '@/lib/icons'

// Synapsek uses the native PKCE account bridge in Billing, never the upstream
// provider OAuth endpoint. Do not advertise funded models before server approval.
export function SynapsekProviderRow({ onClick, label }: { onClick: () => void; label?: string }) {
  const { locale } = useI18n()

  return (
    <RowButton
      aria-label={label || synapsekStartCopy[locale].title}
      className="flex w-full items-center justify-between gap-4 rounded-lg bg-primary/[0.06] px-3 py-3 text-left hover:bg-primary/10"
      onClick={onClick}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <img alt="" className="h-6 w-auto rounded" src={`${import.meta.env.BASE_URL}synapsek-wordmark.png`} />
          <span className="sr-only">Synapsek Labs</span>
        </div>
        <p className="mt-2 text-sm font-medium">{label || synapsekStartCopy[locale].title}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{synapsekStartCopy[locale].benefit}</p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-primary" />
    </RowButton>
  )
}
