import {
  ArrowLeft, CreditCard, Database, Receipt, RotateCcw, ShieldCheck, TrendingUp, Users, Wallet, Webhook,
} from 'lucide-react';
import { PageTitle, Panel, Pill } from '../components/ui';
import type { AdminPageProps } from '../pageProps';

const PROVIDERS = ['Payme', 'Click', 'Uzum'] as const;

const UPCOMING_METRICS = [
  {
    key: 'active_subscriptions',
    title: 'Faol obunalar',
    description: 'Tarif rejalar böyiça faol obunaçilar, sinov davri va avtomatik uzaytiriş uluşi.',
    icon: Users,
  },
  {
    key: 'monthly_revenue',
    title: 'Oylik daromad',
    description: 'Payme, Click va Uzum orqali tasdiqlangan oylik tuşumlar hamda oldingi oy bilan taqqoslaş.',
    icon: TrendingUp,
  },
  {
    key: 'payment_history',
    title: 'Tölovlar tarixi',
    description: 'Har bir tranzaksiya holati, provayder identifikatori, kvitansiya va foydalanuvçi hisobi.',
    icon: Receipt,
  },
  {
    key: 'refunds',
    title: 'Qaytarilgan tölovlar',
    description: 'Bekor qilingan yoki qaytarilgan tölovlar röyxati, sabablari va admin audit yozuvlari.',
    icon: RotateCcw,
  },
] as const;

const INTEGRATION_STEPS = [
  {
    icon: Database,
    title: 'Billing jadvallari va migratsiya',
    detail: 'Obuna rejalari, faol obunalar va tölov tranzaksiyalari uçun server jadvallarini yaratiş.',
  },
  {
    icon: Webhook,
    title: 'Payme / Click / Uzum webhooklari',
    detail: 'Tölov provayderlaridan keladigan tasdiqlangan webhooklarni serverda tekşiriş va qayta işlaş.',
  },
  {
    icon: ShieldCheck,
    title: 'Ruxsat bilan himoyalangan hisobotlar',
    detail: 'Faqat vakolatli administratorlar uçun real moliyaviy RPC körsatkiçlarini faollaştiriş.',
  },
] as const;

export default function FinancePage({ navigate }: AdminPageProps) {
  return (
    <div className="space-y-5">
      <PageTitle
        title="Moliya va obunalar"
        description="Tölov şlyuzlari, obunalar va moliyaviy tranzaksiyalar bölimi."
        actions={<Pill tone="amber" dot>Tölov tizimi ulanmagan</Pill>}
      />

      {/* Honest empty state */}
      <Panel>
        <div className="mx-auto flex max-w-2xl flex-col items-center py-6 text-center">
          <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-brand/10 text-brand ring-1 ring-brand/15">
            <Wallet aria-hidden="true" className="size-7" />
          </span>
          <h2 className="text-lg font-extrabold tracking-tight text-ink">
            Tölov tizimi hali integratsiya qilinmagan
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slatefine">
            Payme, Click va Uzum tölov tizimlari hamda obuna jadvallari platformaga hali ulanmagan.
            Şu sababli bu bölimda sun’iy yoki taxminiy raqamlar körsatilmaydi — faqat real tranzaksiyalar
            yoqilgandan keyin haqiqiy körsatkiçlar paydo böladi.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {PROVIDERS.map((provider) => (
              <span
                key={provider}
                className="inline-flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3.5 py-2 text-xs font-bold text-ink"
              >
                <CreditCard aria-hidden="true" className="size-3.5 text-slatefine" />
                <span>{provider}</span>
                <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-semibold text-slatefine">
                  Ulanmagan
                </span>
              </span>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="admin-btn admin-btn-outline"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Dashboardga qaytiş
            </button>
          </div>
        </div>
      </Panel>

      {/* Metrics that will appear once billing is connected */}
      <Panel
        title="Integratsiyadan keyin körinadigan körsatkiçlar"
        subtitle="Billing jadvallari va tölov webhooklari ulangandan söng quyidagi bölimlar faollaşadi"
      >
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {UPCOMING_METRICS.map((metric) => {
            const Icon = metric.icon;
            return (
              <article
                key={metric.key}
                className="flex items-start gap-3.5 rounded-2xl border border-hairline bg-canvas/70 p-4"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink">{metric.title}</h3>
                    <Pill tone="slate">Ulangandan keyin</Pill>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slatefine">{metric.description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </Panel>

      {/* Technical integration steps */}
      <Panel
        title="Integratsiya uçun zarur bosqiçlar"
        subtitle="Haqiqiy moliyaviy hisobotlarni işga tuşiriş rejasi"
      >
        <ol className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {INTEGRATION_STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li
                key={step.title}
                className="rounded-xl border border-hairline bg-canvas/60 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-8 place-items-center rounded-lg bg-paper text-brand ring-1 ring-hairline">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="text-[11px] font-extrabold tabular-nums text-faint">0{index + 1}</span>
                </div>
                <h3 className="mt-3 text-xs font-bold text-ink">{step.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slatefine">{step.detail}</p>
              </li>
            );
          })}
        </ol>
      </Panel>
    </div>
  );
}
