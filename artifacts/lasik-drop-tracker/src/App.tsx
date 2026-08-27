import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Eye,
  Info,
  LockKeyhole,
  Menu,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sunrise,
  TimerReset,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  Link,
  Route,
  Router as WouterRouter,
  Switch,
  useLocation,
} from 'wouter';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';

type TaperStage = { from: number; to: number; times: number };
type Medication = {
  id: string;
  name: string;
  label: string;
  color: string;
  kind: 'daily' | 'taper';
  duration: number;
  taper: TaperStage[];
};
type Dose = {
  id: string;
  medicationId: string;
  medication: Medication;
  time: string;
  index: number;
  day: number;
};
type RecordMap = Record<string, { takenAt: string }>;
type AppState = {
  setupComplete: boolean;
  surgeryDate: string;
  wakeTime: string;
  bedTime: string;
  gapMinutes: number;
  medications: Medication[];
  records: RecordMap;
  snoozed: Record<string, string>;
};

const seedMeds: Medication[] = [
  {
    id: 'optheez',
    name: 'Optheez',
    label: 'Lubricating drops',
    color: '#efb545',
    kind: 'daily',
    duration: 30,
    taper: [{ from: 1, to: 30, times: 7 }],
  },
  {
    id: 'moxi',
    name: 'Moxifloxacin',
    label: 'Antibiotic',
    color: '#1d9b91',
    kind: 'taper',
    duration: 20,
    taper: [
      { from: 1, to: 4, times: 6 },
      { from: 5, to: 8, times: 5 },
      { from: 9, to: 12, times: 4 },
      { from: 13, to: 16, times: 3 },
      { from: 17, to: 20, times: 2 },
    ],
  },
  {
    id: 'eyebradex',
    name: 'Eyebradex',
    label: 'Anti-inflammatory',
    color: '#e87863',
    kind: 'taper',
    duration: 20,
    taper: [
      { from: 1, to: 4, times: 6 },
      { from: 5, to: 8, times: 5 },
      { from: 9, to: 12, times: 4 },
      { from: 13, to: 16, times: 3 },
      { from: 17, to: 20, times: 2 },
    ],
  },
  {
    id: 'loteprednol',
    name: 'Loteprednol',
    label: 'Steroid drop',
    color: '#6c7be5',
    kind: 'taper',
    duration: 30,
    taper: [
      { from: 1, to: 10, times: 4 },
      { from: 11, to: 20, times: 3 },
      { from: 21, to: 30, times: 2 },
    ],
  },
  {
    id: 'nafamine',
    name: 'Nafamine',
    label: 'Anti-inflammatory',
    color: '#8b6bb5',
    kind: 'daily',
    duration: 14,
    taper: [{ from: 1, to: 14, times: 4 }],
  },
  {
    id: 'nepanac',
    name: 'Nepanac',
    label: 'Pain & inflammation',
    color: '#d96f9a',
    kind: 'daily',
    duration: 14,
    taper: [{ from: 1, to: 14, times: 4 }],
  },
];

const queryClient = new QueryClient();
const STORAGE_KEY = 'lasik-drop-tracker-v1';
const pad = (n: number) => String(n).padStart(2, '0');
const dateKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const currentDateKey = () => dateKey(new Date());
const parseTime = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};
const timeFromMinutes = (minutes: number) =>
  `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
const formatTime = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${hours % 12 || 12}:${pad(minutes)} ${suffix}`;
};
const formatDate = (
  value: string,
  options: Intl.DateTimeFormatOptions = {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  },
) => new Intl.DateTimeFormat('en-US', options).format(new Date(`${value}T12:00:00`));
const addDays = (value: string, amount: number) => {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return dateKey(date);
};
const dayNumber = (surgeryDate: string, value = currentDateKey()) =>
  Math.max(
    1,
    Math.floor(
      (new Date(`${value}T12:00:00`).getTime() -
        new Date(`${surgeryDate}T12:00:00`).getTime()) /
        86400000,
    ) + 1,
  );
const defaultState = (): AppState => ({
  setupComplete: false,
  surgeryDate: currentDateKey(),
  wakeTime: '07:00',
  bedTime: '22:00',
  gapMinutes: 15,
  medications: seedMeds,
  records: {},
  snoozed: {},
});

function useTracker() {
  const [state, setState] = useState<AppState>(() => {
    try {
      return {
        ...defaultState(),
        ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'),
      };
    } catch {
      return defaultState();
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const update = (patch: Partial<AppState>) =>
    setState((current) => ({ ...current, ...patch }));

  const dosesFor = (date: string): Dose[] => {
    const day = dayNumber(state.surgeryDate, date);
    const start = parseTime(state.wakeTime);
    const end = Math.max(start + 60, parseTime(state.bedTime));
    const span = end - start;
    const active = state.medications.flatMap((medication) => {
      const phase = medication.taper.find(
        (stage) => day >= stage.from && day <= stage.to,
      );
      if (!phase) return [];
      return Array.from({ length: Math.max(1, phase.times) }, (_, index) => ({
        medicationId: medication.id,
        medication,
        index,
        day,
        time: timeFromMinutes(
          start +
            Math.round(
              (span * index) / Math.max(1, phase.times - 1),
            ),
        ),
        id: `${date}-${medication.id}-${index}`,
      }));
    });

    const ordered = active.sort(
      (a, b) =>
        parseTime(a.time) - parseTime(b.time) ||
        a.medication.name.localeCompare(b.medication.name),
    );
    const separated: Dose[] = [];
    ordered.forEach((dose) => {
      const snoozedUntil = state.snoozed[dose.id];
      const snoozeTime = snoozedUntil
        ? new Date(snoozedUntil).getHours() * 60 +
          new Date(snoozedUntil).getMinutes()
        : 0;
      const planned = Math.max(parseTime(dose.time), snoozeTime);
      const afterPrevious = separated.length
        ? parseTime(separated[separated.length - 1].time) + state.gapMinutes
        : planned;
      separated.push({
        ...dose,
        time: timeFromMinutes(Math.max(planned, afterPrevious)),
      });
    });
    return separated.sort((a, b) => parseTime(a.time) - parseTime(b.time));
  };

  const takeDose = (dose: Dose) => {
    if (state.records[dose.id]) return true;
    const now = new Date();
    setState((current) => ({
      ...current,
      records: {
        ...current.records,
        [dose.id]: { takenAt: now.toISOString() },
      },
      snoozed: Object.fromEntries(
        Object.entries(current.snoozed).filter(([id]) => id !== dose.id),
      ),
    }));
    return true;
  };

  const snoozeDose = (dose: Dose) =>
    setState((current) => ({
      ...current,
      snoozed: {
        ...current.snoozed,
        [dose.id]: new Date(Date.now() + 15 * 60000).toISOString(),
      },
    }));

  const reset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(defaultState());
  };

  return { state, update, dosesFor, takeDose, snoozeDose, reset };
}

function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-3 no-underline"
      data-testid="link-brand"
    >
      <span className="grid size-10 place-items-center rounded-[14px] bg-[hsl(var(--accent))] text-[hsl(var(--accent-foreground))] shadow-sm">
        <Eye size={21} strokeWidth={2.5} />
      </span>
      <span>
        <strong className="block text-[15px] tracking-[-.03em]">clearview</strong>
        <span className="block text-[10px] font-bold uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">
          recovery companion
        </span>
      </span>
    </Link>
  );
}

function SafetyNotice() {
  return (
    <div className="mx-auto flex w-full max-w-[1120px] items-start gap-3 border-t border-[hsl(var(--border))] px-5 py-5 text-[11px] leading-relaxed text-[hsl(var(--muted-foreground))] md:px-8">
      <ShieldCheck
        className="mt-0.5 shrink-0 text-[hsl(var(--primary))]"
        size={16}
      />
      <span>
        <strong className="text-[hsl(var(--foreground))]">
          A gentle reminder.
        </strong>{' '}
        Follow the medication schedule provided by your ophthalmologist. This
        tracker does not replace medical advice.
      </span>
    </div>
  );
}

function Shell({
  children,
  setup,
}: {
  children: ReactNode;
  setup?: boolean;
}) {
  const [location] = useLocation();
  const nav = [
    { href: '/', label: 'Today', icon: Sunrise },
    { href: '/calendar', label: 'Calendar', icon: CalendarDays },
    { href: '/plan', label: 'Your plan', icon: TimerReset },
    { href: '/settings', label: 'Settings', icon: Settings2 },
  ];
  if (setup)
    return (
      <main className="app-noise min-h-[100dvh] bg-[hsl(var(--background))]">
        {children}
      </main>
    );
  return (
    <div className="app-noise min-h-[100dvh] bg-[hsl(var(--background))]">
      <aside className="fixed inset-y-0 left-0 hidden w-[228px] flex-col border-r border-[hsl(var(--border))] bg-[hsl(var(--sidebar))] p-6 text-[hsl(var(--sidebar-foreground))] lg:flex">
        <Brand />
        <div className="mt-16 space-y-2">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              data-testid={`link-nav-${label.toLowerCase().replace(' ', '-')}`}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                location === href
                  ? 'bg-white/12 text-white'
                  : 'text-white/65 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </div>
        <div className="mt-auto rounded-2xl border border-white/10 bg-white/6 p-4 text-xs leading-relaxed text-white/65">
          <Sparkles size={17} className="mb-3 text-[hsl(var(--accent))]" />
          <p className="m-0">Small steps, steady healing. You’re doing well.</p>
        </div>
      </aside>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-[hsl(var(--border))] bg-[hsl(var(--background))]/95 px-5 py-4 backdrop-blur lg:hidden">
        <Brand />
        <button
          className="grid size-10 place-items-center rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]"
          data-testid="button-open-menu"
          aria-label="Open menu"
        >
          <Menu size={19} />
        </button>
      </header>
      <main className="pb-24 lg:ml-[228px] lg:pb-0">
        {children}
        <SafetyNotice />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-10 grid h-[72px] grid-cols-4 border-t border-[hsl(var(--border))] bg-[hsl(var(--card))]/95 px-2 backdrop-blur lg:hidden">
        {nav.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            data-testid={`link-bottom-${label.toLowerCase().replace(' ', '-')}`}
            className={`flex flex-col items-center justify-center gap-1 text-[10px] font-bold ${
              location === href
                ? 'text-[hsl(var(--primary))]'
                : 'text-[hsl(var(--muted-foreground))]'
            }`}
          >
            <Icon size={19} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

function PageIntro({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="mb-2 flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[.18em] text-[hsl(var(--primary))]">
          <span className="size-1.5 rounded-full bg-[hsl(var(--accent))]" />
          {eyebrow}
        </p>
        <h1 className="m-0 text-[clamp(2rem,5vw,3.2rem)] font-extrabold leading-[1.04] tracking-[-.06em]">
          {title}
        </h1>
      </div>
      {children}
    </div>
  );
}

function ProgressRing({ value, size = 150 }: { value: number; size?: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * value;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="size-full">
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="hsl(var(--secondary))"
          strokeWidth="10"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          className="ring-progress transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <strong className="block text-3xl font-extrabold tracking-[-.07em]">
          {Math.round(value * 100)}
          <sup className="text-base">%</sup>
        </strong>
        <span className="block text-[10px] font-bold uppercase tracking-widest text-[hsl(var(--muted-foreground))]">
          complete
        </span>
      </div>
    </div>
  );
}

function DoseCard({
  dose,
  taken,
  takenAt,
  locked,
  overdue,
  onTake,
  onSnooze,
}: {
  dose: Dose;
  taken: boolean;
  takenAt?: string;
  locked: boolean;
  overdue: boolean;
  onTake: () => void;
  onSnooze: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border bg-[hsl(var(--card))] p-4 shadow-[var(--shadow-sm)] transition-all ${
        taken
          ? 'border-[hsl(var(--primary))]/30 bg-[hsl(var(--primary))]/[.045]'
          : overdue
            ? 'border-[hsl(var(--destructive))]/45 bg-[hsl(var(--destructive))]/[.045]'
            : locked
              ? 'border-[hsl(var(--border))] opacity-70'
              : 'border-[hsl(var(--border))] hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]'
      }`}
      data-testid={`card-dose-${dose.id}`}
    >
      <span
        className="absolute inset-y-0 left-0 w-1"
        style={{ backgroundColor: dose.medication.color }}
      />
      <div className="flex items-center gap-3 pl-1">
        <div
          className="grid size-11 shrink-0 place-items-center rounded-xl text-sm font-extrabold"
          style={{
            backgroundColor: `${dose.medication.color}1c`,
            color: dose.medication.color,
          }}
        >
          {taken ? <Check size={20} strokeWidth={3} /> : <Clock3 size={18} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3
              className={`m-0 truncate text-sm font-extrabold ${
                taken ? 'text-[hsl(var(--primary))]' : ''
              }`}
            >
              {dose.medication.name}
            </h3>
            {taken && (
              <span className="rounded-full bg-[hsl(var(--primary))]/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[hsl(var(--primary))]">
                Taken
              </span>
            )}
            {!taken && overdue && (
              <span className="rounded-full bg-[hsl(var(--destructive))]/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[hsl(var(--destructive))]">
                Overdue
              </span>
            )}
          </div>
          <p className="m-0 mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">
            {dose.medication.label} · dose {dose.index + 1}
          </p>
        </div>
        <time className="font-mono text-xs font-medium text-[hsl(var(--muted-foreground))]">
          {formatTime(dose.time)}
        </time>
      </div>
      {!taken && (
        <div className="mt-4 flex gap-2 pl-[60px]">
          <button
            onClick={onTake}
            data-testid={`button-take-${dose.id}`}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-3 text-xs font-extrabold text-white transition-transform hover:scale-[1.01] active:scale-[.98]"
          >
            <Check size={15} />
            TAKEN NOW
          </button>
          <button
            onClick={onSnooze}
            data-testid={`button-snooze-${dose.id}`}
            className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-[hsl(var(--border))] px-3 text-[11px] font-extrabold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--secondary))]"
            aria-label="Snooze dose for 15 minutes"
          >
            <Bell size={15} />
            SNOOZE
          </button>
        </div>
      )}
      {locked && !taken && (
        <div className="mt-3 flex items-center gap-2 pl-[60px] text-[11px] font-semibold text-[hsl(var(--accent-foreground))]">
          <LockKeyhole size={14} />
          Gap reminder: recording this dose anyway
        </div>
      )}
      {taken && (
        <div className="mt-3 flex items-center justify-between border-t border-[hsl(var(--border))]/60 pt-3 pl-[60px]">
          <span className="text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
            Recorded at{' '}
            {takenAt
              ? formatTime(new Date(takenAt).toTimeString().slice(0, 5))
              : 'now'}
          </span>
          <button
            onClick={() => setOpen(!open)}
            data-testid={`button-dose-details-${dose.id}`}
            className="text-[11px] font-extrabold text-[hsl(var(--primary))]"
          >
            {open ? 'Hide' : 'Details'}
          </button>
        </div>
      )}
      {open && (
        <div className="mt-3 rounded-xl bg-[hsl(var(--secondary))]/60 p-3 text-xs leading-relaxed text-[hsl(var(--secondary-foreground))]">
          Dose recorded permanently in your history. If this was not the
          intended drop, contact your ophthalmologist.
        </div>
      )}
    </div>
  );
}

function MedicationCounter({
  medication,
  doses,
  records,
}: {
  medication: Medication;
  doses: Dose[];
  records: RecordMap;
}) {
  const completed = doses.filter((dose) => records[dose.id]).length;
  return (
    <section
      className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 shadow-[var(--shadow-sm)]"
      data-testid={`counter-${medication.id}`}
    >
      <div className="flex items-center gap-3">
        <span
          className="size-3 rounded-full"
          style={{ backgroundColor: medication.color }}
        />
        <div className="min-w-0 flex-1">
          <h3 className="m-0 text-sm font-extrabold">{medication.name}</h3>
          <p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">
            Today: {completed} / {doses.length} taken
          </p>
        </div>
        <strong className="font-mono text-sm text-[hsl(var(--primary))]">
          {completed}/{doses.length}
        </strong>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {doses.map((dose) => (
          <span
            key={dose.id}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] font-bold ${
              records[dose.id]
                ? 'bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]'
                : 'bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))]'
            }`}
          >
            {records[dose.id] ? <Check size={11} /> : '○'}{' '}
            {formatTime(dose.time)}
          </span>
        ))}
        {doses.length === 0 && (
          <span className="text-xs text-[hsl(var(--muted-foreground))]">
            Finished for this recovery day.
          </span>
        )}
      </div>
    </section>
  );
}

function TodayPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state, dosesFor, takeDose, snoozeDose } = tracker;
  const today = currentDateKey();
  const [now, setNow] = useState(Date.now());
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);
  const doses = useMemo(() => dosesFor(today), [state, today]);
  const currentMinutes = new Date(now).getHours() * 60 + new Date(now).getMinutes();
  const taken = doses.filter((dose) => state.records[dose.id]);
  const next = doses.find(
    (dose) =>
      !state.records[dose.id] &&
      parseTime(dose.time) >= currentMinutes - state.gapMinutes,
  );
  const overdue = doses.filter(
    (dose) =>
      !state.records[dose.id] &&
      parseTime(dose.time) < currentMinutes - state.gapMinutes,
  );
  const lastTaken = Object.entries(state.records)
    .filter(
      ([, record]) =>
        new Date(record.takenAt).toDateString() === new Date().toDateString(),
    )
    .sort(
      ([, first], [, second]) =>
        new Date(second.takenAt).getTime() - new Date(first.takenAt).getTime(),
    )[0];
  const lock = (dose: Dose) =>
    Boolean(
      lastTaken &&
        new Date(lastTaken[1].takenAt).getTime() >
          Date.now() - state.gapMinutes * 60000 &&
        !state.records[dose.id] &&
        !lastTaken[0].includes(`-${dose.medicationId}-`),
    );

  useEffect(() => {
    if (
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted'
    )
      return;
    const due = doses.find(
      (dose) =>
        !state.records[dose.id] && parseTime(dose.time) <= currentMinutes,
    );
    if (due) {
      const reminderKey = `clearview-reminder-${due.id}`;
      if (!sessionStorage.getItem(reminderKey)) {
        const overdueNow = currentMinutes > parseTime(due.time) + state.gapMinutes;
        new Notification(
          overdueNow
            ? `${due.medication.name} is overdue.`
            : `${due.medication.name} is due now.`,
          {
            body: overdueNow
              ? 'It is still not marked as taken. Do not double up.'
              : `Your scheduled ${formatTime(due.time)} drop is due now.`,
          },
        );
        sessionStorage.setItem(reminderKey, 'sent');
      }
    }
    if (lastTaken) {
      const readyAt =
        new Date(lastTaken[1].takenAt).getTime() +
        state.gapMinutes * 60000;
      const nextDifferent = doses.find(
        (dose) =>
          !state.records[dose.id] &&
          !lastTaken[0].includes(`-${dose.medicationId}-`),
      );
      const gapKey = `clearview-gap-${lastTaken[0]}`;
      if (nextDifferent && now >= readyAt && !sessionStorage.getItem(gapKey)) {
        new Notification('15-minute gap complete.', {
          body: `Taken ✓ — ${nextDifferent.medication.name} is next.`,
        });
        sessionStorage.setItem(gapKey, 'sent');
      }
    }
  }, [doses, state.records, state.gapMinutes, now, currentMinutes, lastTaken]);

  const take = (dose: Dose) => {
    if (!takeDose(dose)) {
      setNotice(`Wait ${state.gapMinutes} minutes between different drops.`);
      window.setTimeout(() => setNotice(''), 3500);
    }
  };
  const countdown = next
    ? parseTime(next.time) - currentMinutes > 0
      ? `Next drop in ${parseTime(next.time) - currentMinutes} minute${
          parseTime(next.time) - currentMinutes === 1 ? '' : 's'
        }`
      : 'Next drop is ready now'
    : 'All scheduled drops recorded';

  return (
    <Shell>
      <div className="mx-auto max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
        <PageIntro eyebrow={`Day ${dayNumber(state.surgeryDate)} of 30`} title="Take it one drop at a time.">
          <div className="flex items-center gap-2 text-right text-xs font-semibold text-[hsl(var(--muted-foreground))]">
            <CalendarDays size={15} />
            {formatDate(today, { weekday: 'long', month: 'short', day: 'numeric' })}
          </div>
        </PageIntro>
        {notice && (
          <div
            className="mb-5 flex items-center gap-3 rounded-xl border border-[hsl(var(--accent))]/50 bg-[hsl(var(--accent))]/15 px-4 py-3 text-sm font-bold text-[hsl(var(--accent-foreground))]"
            role="alert"
            data-testid="status-gap-warning"
          >
            <Info size={17} />
            {notice}
            <button className="ml-auto" onClick={() => setNotice('')} aria-label="Dismiss warning">
              <X size={16} />
            </button>
          </div>
        )}
        <section className="fade-up mb-7 overflow-hidden rounded-[1.5rem] bg-[hsl(var(--sidebar))] p-6 text-white shadow-[var(--shadow-md)] md:flex md:items-center md:justify-between md:p-8">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[.16em] text-white/55">
              Today’s rhythm
            </p>
            <h2 className="m-0 max-w-md text-2xl font-extrabold leading-tight tracking-[-.04em] md:text-3xl">
              {taken.length === doses.length
                ? 'You’ve completed today’s plan.'
                : `${taken.length} of ${doses.length} doses are behind you.`}
            </h2>
            <p className="mb-0 mt-3 max-w-sm text-sm leading-relaxed text-white/65">
              {taken.length === doses.length
                ? 'A quiet win. Rest your eyes and keep following your care plan.'
                : 'Your schedule is spaced for calm, consistent recovery.'}
            </p>
          </div>
          <div className="mt-7 flex items-center gap-6 md:mt-0">
            <ProgressRing value={doses.length ? taken.length / doses.length : 0} size={142} />
            <div className="hidden border-l border-white/15 pl-6 md:block">
              <span className="block text-xs text-white/50">Next up</span>
              <strong className="mt-1 block text-lg">
                {next ? formatTime(next.time) : 'All clear'}
              </strong>
            </div>
          </div>
        </section>
        {next && !state.records[next.id] && (
          <section className="fade-up-2 mb-7 rounded-2xl border border-[hsl(var(--accent))]/50 bg-[hsl(var(--accent))]/20 p-5">
            <div className="flex items-start gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--accent))] text-[hsl(var(--accent-foreground))]">
                <Zap size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--accent-foreground))]">
                  {countdown}
                </p>
                <h2 className="m-0 mt-1 text-xl font-extrabold tracking-[-.04em]">
                  {next.medication.name}{' '}
                  <span className="font-medium text-[hsl(var(--muted-foreground))]">
                    at {formatTime(next.time)}
                  </span>
                </h2>
                <p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  The next scheduled eye drop in your timeline.
                </p>
              </div>
            </div>
          </section>
        )}
        {overdue.length > 0 && (
          <section className="mb-7 rounded-2xl border border-[hsl(var(--destructive))]/25 bg-[hsl(var(--destructive))]/[.06] p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--destructive))]">
                  Needs attention
                </p>
                <h2 className="m-0 mt-1 text-lg font-extrabold tracking-[-.03em]">
                  {overdue.length} dose{overdue.length > 1 ? 's' : ''} past the suggested time
                </h2>
              </div>
              <Info size={18} className="text-[hsl(var(--destructive))]" />
            </div>
            <p className="m-0 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">
              Do not double up or catch up. Take the next dose when it is safe,
              or check with your ophthalmologist.
            </p>
          </section>
        )}
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">
              Today’s timeline
            </p>
            <h2 className="m-0 mt-1 text-2xl font-extrabold tracking-[-.05em]">
              The day, in order
            </h2>
          </div>
          <span className="font-mono text-xs text-[hsl(var(--muted-foreground))]">
            {formatTime(state.wakeTime)} — {formatTime(state.bedTime)}
          </span>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {doses.map((dose) => (
            <DoseCard
              key={dose.id}
              dose={dose}
              taken={!!state.records[dose.id]}
              takenAt={state.records[dose.id]?.takenAt}
              locked={lock(dose)}
              overdue={overdue.some((item) => item.id === dose.id)}
              onTake={() => take(dose)}
              onSnooze={() => snoozeDose(dose)}
            />
          ))}
        </div>
        {doses.length === 0 && (
          <EmptyState
            title="Your plan is resting"
            body="No drops are scheduled for today. Check your plan or ask your ophthalmologist if this looks unexpected."
          />
        )}
        <div className="mb-4 mt-10">
          <p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">
            Smart dose counter
          </p>
          <h2 className="m-0 mt-1 text-2xl font-extrabold tracking-[-.05em]">
            By medication
          </h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {state.medications.map((medication) => (
            <MedicationCounter
              key={medication.id}
              medication={medication}
              doses={doses.filter((dose) => dose.medicationId === medication.id)}
              records={state.records}
            />
          ))}
        </div>
      </div>
    </Shell>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))] p-10 text-center">
      <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-[hsl(var(--secondary))] text-[hsl(var(--primary))]">
        <Eye size={21} />
      </div>
      <h3 className="m-0 text-lg font-extrabold tracking-[-.03em]">{title}</h3>
      <p className="mx-auto mb-0 mt-2 max-w-sm text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">
        {body}
      </p>
    </div>
  );
}

function CalendarPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state, dosesFor } = tracker;
  const today = currentDateKey();
  const [selected, setSelected] = useState(today);
  const days = Array.from({ length: 30 }, (_, index) =>
    addDays(state.surgeryDate, index),
  );
  const summary = (date: string) => {
    const doses = dosesFor(date);
    const done = doses.filter((dose) => state.records[dose.id]).length;
    const missed = date < today ? Math.max(0, doses.length - done) : 0;
    return {
      total: doses.length,
      done,
      missed,
      percent: doses.length ? Math.round((done / doses.length) * 100) : 0,
    };
  };
  const selectedDoses = dosesFor(selected);
  const current = summary(selected);
  const totals = days.reduce(
    (all, date) => {
      const item = summary(date);
      return {
        scheduled: all.scheduled + item.total,
        done: all.done + item.done,
        missed: all.missed + item.missed,
      };
    },
    { scheduled: 0, done: 0, missed: 0 },
  );
  return (
    <Shell>
      <div className="mx-auto max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
        <PageIntro eyebrow="Recovery map" title="Thirty days, one view." />
        <div className="mb-7 grid grid-cols-3 gap-2 md:max-w-xl md:gap-3">
          {[
            ['Scheduled', totals.scheduled, 'text-[hsl(var(--foreground))]'],
            ['Taken', totals.done, 'text-[hsl(var(--primary))]'],
            ['Missed', totals.missed, 'text-[hsl(var(--destructive))]'],
          ].map(([label, value, color]) => (
            <div
              className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 shadow-[var(--shadow-sm)]"
              key={label}
            >
              <span className="block text-[10px] font-extrabold uppercase tracking-widest text-[hsl(var(--muted-foreground))]">
                {label}
              </span>
              <strong className={`mt-2 block text-2xl font-extrabold tracking-[-.06em] ${color}`}>
                {value}
              </strong>
            </div>
          ))}
        </div>
        <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 shadow-[var(--shadow-sm)] md:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="m-0 text-lg font-extrabold tracking-[-.04em]">
                Recovery calendar
              </h2>
              <p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Select a day to see its history.
              </p>
            </div>
            <span className="rounded-full bg-[hsl(var(--secondary))] px-3 py-1 text-xs font-extrabold text-[hsl(var(--secondary-foreground))]">
              {Math.round(
                days.reduce((total, date) => total + summary(date).percent, 0) /
                  30,
              )}
              % average
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-7 md:grid-cols-10">
            {days.map((date, index) => {
              const item = summary(date);
              const isToday = date === today;
              const selectedDay = date === selected;
              return (
                <button
                  key={date}
                  onClick={() => setSelected(date)}
                  data-testid={`button-calendar-day-${index + 1}`}
                  className={`relative min-h-[86px] rounded-xl border p-2 text-left transition-all hover:-translate-y-0.5 ${
                    selectedDay
                      ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary))]/[.08] ring-2 ring-[hsl(var(--primary))]/15'
                      : 'border-[hsl(var(--border))] bg-[hsl(var(--background))]'
                  }`}
                >
                  <span className="block text-[10px] font-extrabold uppercase text-[hsl(var(--muted-foreground))]">
                    Day
                  </span>
                  <strong className="block text-lg tracking-[-.05em]">
                    {index + 1}
                  </strong>
                  <span className="mt-1 block font-mono text-[9px] font-bold text-[hsl(var(--muted-foreground))]">
                    {item.done}/{item.total}
                  </span>
                  <span className="absolute bottom-2 left-2 right-2 h-1 rounded-full bg-[hsl(var(--border))]">
                    <span
                      className={`block h-full rounded-full ${
                        item.percent === 100
                          ? 'bg-[hsl(var(--primary))]'
                          : item.percent > 0
                            ? 'bg-[hsl(var(--accent))]'
                            : 'bg-transparent'
                      }`}
                      style={{ width: `${item.percent}%` }}
                    />
                  </span>
                  {item.missed > 0 && (
                    <span className="absolute right-2 top-2 text-[9px] font-extrabold text-[hsl(var(--destructive))]">
                      {item.missed} missed
                    </span>
                  )}
                  {isToday && (
                    <span className="absolute right-2 top-2 size-1.5 rounded-full bg-[hsl(var(--accent))]" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
        <section className="mt-7">
          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--primary))]">
                {selected === today
                  ? 'Today'
                  : formatDate(selected, {
                      weekday: 'long',
                      month: 'short',
                      day: 'numeric',
                    })}
              </p>
              <h2 className="m-0 mt-1 text-2xl font-extrabold tracking-[-.05em]">
                Day {dayNumber(state.surgeryDate, selected)} history
              </h2>
            </div>
            <span className="font-mono text-xs text-[hsl(var(--muted-foreground))]">
              {current.done}/{current.total} taken · {current.missed} missed
            </span>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {selectedDoses.map((dose) => (
              <div
                key={dose.id}
                className="flex items-center gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 py-3"
                data-testid={`row-history-${dose.id}`}
              >
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: dose.medication.color }}
                />
                <span className="flex-1 text-sm font-bold">
                  {dose.medication.name}
                </span>
                <span className="font-mono text-xs text-[hsl(var(--muted-foreground))]">
                  {formatTime(dose.time)}
                </span>
                {state.records[dose.id] ? (
                  <span className="flex items-center gap-1 text-[11px] font-bold text-[hsl(var(--primary))]">
                    <Check size={17} />
                    {formatTime(
                      new Date(state.records[dose.id].takenAt)
                        .toTimeString()
                        .slice(0, 5),
                    )}
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-[hsl(var(--destructive))]">
                    {selected < today ? 'Missed' : 'Upcoming'}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </Shell>
  );
}

function PlanPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state } = tracker;
  const current = dayNumber(state.surgeryDate);
  return (
    <Shell>
      <div className="mx-auto max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
        <PageIntro eyebrow="Your care plan" title="Know what changes next." />
        <div className="mb-7 rounded-2xl border border-[hsl(var(--primary))]/25 bg-[hsl(var(--primary))]/[.07] p-5">
          <div className="flex gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--primary))] text-white">
              <Eye size={18} />
            </div>
            <div>
              <p className="m-0 text-[10px] font-extrabold uppercase tracking-[.15em] text-[hsl(var(--primary))]">
                You are here
              </p>
              <h2 className="m-0 mt-1 text-xl font-extrabold tracking-[-.04em]">
                Recovery day {Math.min(current, 30)}
              </h2>
              <p className="m-0 mt-1 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">
                Your schedule adapts as each medication reaches its next phase.
              </p>
            </div>
          </div>
        </div>
        <div className="space-y-4">
          {state.medications.map((medication) => {
            const phase = medication.taper.find(
              (stage) => current >= stage.from && current <= stage.to,
            );
            const next = medication.taper.find((stage) => stage.from > current);
            const finished = !phase;
            const daysUntil = next ? Math.max(0, next.from - current) : 0;
            return (
              <section
                key={medication.id}
                className="overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-[var(--shadow-sm)]"
                data-testid={`card-plan-${medication.id}`}
              >
                <div className="flex items-center gap-4 p-5">
                  <span
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-sm font-extrabold"
                    style={{
                      backgroundColor: `${medication.color}1c`,
                      color: medication.color,
                    }}
                  >
                    {medication.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="m-0 text-base font-extrabold tracking-[-.03em]">
                      {medication.name}
                    </h2>
                    <p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                      {medication.label}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
                      finished
                        ? 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]'
                        : 'bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]'
                    }`}
                  >
                    {finished ? 'Finished' : `${phase?.times}× daily`}
                  </span>
                </div>
                <div className="border-t border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 px-5 py-4">
                  <div className="relative pl-6">
                    <span
                      className="absolute left-0 top-1.5 size-2.5 rounded-full"
                      style={{ backgroundColor: medication.color }}
                    />
                    <p className="m-0 text-xs font-bold">
                      {finished
                        ? `Completed after day ${medication.duration}`
                        : `Days ${phase?.from}–${phase?.to} · ${phase?.times} doses each day`}
                    </p>
                    {next && (
                      <p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                        {daysUntil === 1
                          ? 'Tomorrow'
                          : `In ${daysUntil} days`}
                        , changes to {next.times}× daily on day {next.from}.
                      </p>
                    )}
                    {!finished && !next && (
                      <p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                        Continue through day {phase?.to}.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </Shell>
  );
}

function SettingsCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 shadow-[var(--shadow-sm)] md:p-6">
      <h2 className="m-0 text-lg font-extrabold tracking-[-.04em]">{title}</h2>
      <p className="m-0 mb-5 mt-1 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">
        {description}
      </p>
      {children}
    </section>
  );
}

function SettingsPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state, update, reset } = tracker;
  const [, setLocation] = useLocation();
  const [wake, setWake] = useState(state.wakeTime);
  const [bed, setBed] = useState(state.bedTime);
  const [saved, setSaved] = useState(false);
  const [permission, setPermission] = useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editDuration, setEditDuration] = useState(1);
  const [editTaper, setEditTaper] = useState<TaperStage[]>([]);

  const saveTimes = () => {
    update({ wakeTime: wake, bedTime: bed });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };
  const requestNotifications = async () => {
    if ('Notification' in window) {
      setPermission(await Notification.requestPermission());
    }
  };
  const startEdit = (medication: Medication) => {
    setEditingId(medication.id);
    setEditName(medication.name);
    setEditLabel(medication.label);
    setEditDuration(medication.duration);
    setEditTaper(medication.taper.map((stage) => ({ ...stage })));
  };
  const saveMedication = () => {
    if (!editingId || !editName.trim() || editTaper.length === 0) return;
    const normalized = editTaper
      .map((stage) => ({
        from: Math.max(1, Math.floor(stage.from)),
        to: Math.max(1, Math.floor(stage.to)),
        times: Math.max(1, Math.floor(stage.times)),
      }))
      .sort((a, b) => a.from - b.from);
    update({
      medications: state.medications.map((medication) =>
        medication.id === editingId
          ? {
              ...medication,
              name: editName.trim(),
              label: editLabel.trim() || 'Eye drop',
              duration: Math.max(editDuration, normalized[normalized.length - 1].to),
              taper: normalized,
            }
          : medication,
      ),
    });
    setEditingId(null);
  };
  const updateStage = (
    index: number,
    key: keyof TaperStage,
    value: number,
  ) => {
    setEditTaper((stages) =>
      stages.map((stage, stageIndex) =>
        stageIndex === index ? { ...stage, [key]: value } : stage,
      ),
    );
  };

  return (
    <Shell>
      <div className="mx-auto max-w-[900px] px-5 py-8 md:px-8 md:py-12">
        <PageIntro eyebrow="Preferences" title="Make it fit your day." />
        <div className="space-y-5">
          <SettingsCard
            title="Recovery details"
            description="The anchor for your 30-day timeline."
          >
            <label className="block text-xs font-extrabold text-[hsl(var(--muted-foreground))]">
              SURGERY DATE
              <input
                type="date"
                value={state.surgeryDate}
                onChange={(event) => update({ surgeryDate: event.target.value })}
                data-testid="input-surgery-date"
                className="mt-2 block min-h-12 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-4 text-sm font-bold outline-none focus:border-[hsl(var(--primary))] md:max-w-xs"
              />
            </label>
            <p className="mt-3 flex gap-2 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">
              <Info size={14} className="shrink-0" />
              Changing this date changes which recovery day you see; recorded
              doses remain safe.
            </p>
          </SettingsCard>
          <SettingsCard
            title="Your waking hours"
            description="We’ll recalculate unrecorded doses inside this window."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-extrabold text-[hsl(var(--muted-foreground))]">
                WAKE UP
                <input
                  type="time"
                  value={wake}
                  onChange={(event) => setWake(event.target.value)}
                  data-testid="input-wake-time"
                  className="mt-2 block min-h-12 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-4 text-sm font-bold outline-none focus:border-[hsl(var(--primary))]"
                />
              </label>
              <label className="block text-xs font-extrabold text-[hsl(var(--muted-foreground))]">
                BEDTIME
                <input
                  type="time"
                  value={bed}
                  onChange={(event) => setBed(event.target.value)}
                  data-testid="input-bed-time"
                  className="mt-2 block min-h-12 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-4 text-sm font-bold outline-none focus:border-[hsl(var(--primary))]"
                />
              </label>
            </div>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                onClick={saveTimes}
                data-testid="button-save-times"
                className="min-h-11 rounded-xl bg-[hsl(var(--primary))] px-5 text-xs font-extrabold text-white"
              >
                {saved ? 'Saved' : 'Save waking hours'}
              </button>
              <span className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))]">
                <LockKeyhole size={13} />
                Minimum gap: {state.gapMinutes} minutes
              </span>
            </div>
          </SettingsCard>
          <SettingsCard
            title="Medication list"
            description="Edit names, frequencies, durations, and taper stages to match the plan from your ophthalmologist."
          >
            <div className="divide-y divide-[hsl(var(--border))]">
              {state.medications.map((medication) => (
                <div key={medication.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-3">
                    <span
                      className="size-3 rounded-full"
                      style={{ backgroundColor: medication.color }}
                    />
                    <span className="flex-1 text-sm font-extrabold">
                      {medication.name}
                      <small className="ml-2 font-medium text-[hsl(var(--muted-foreground))]">
                        {medication.label}
                      </small>
                    </span>
                    <button
                      onClick={() => startEdit(medication)}
                      data-testid={`button-edit-medication-${medication.id}`}
                      className="grid size-10 place-items-center rounded-xl text-[hsl(var(--primary))] hover:bg-[hsl(var(--secondary))]"
                      aria-label={`Edit ${medication.name}`}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() =>
                        update({
                          medications: state.medications.filter(
                            (item) => item.id !== medication.id,
                          ),
                        })
                      }
                      data-testid={`button-remove-medication-${medication.id}`}
                      className="grid size-10 place-items-center rounded-xl text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--destructive))]/10 hover:text-[hsl(var(--destructive))]"
                      aria-label={`Remove ${medication.name}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  {editingId === medication.id && (
                    <div className="mt-4 rounded-xl bg-[hsl(var(--background))] p-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-[10px] font-extrabold tracking-wider text-[hsl(var(--muted-foreground))]">
                          MEDICATION NAME
                          <input
                            value={editName}
                            onChange={(event) => setEditName(event.target.value)}
                            data-testid={`input-edit-medication-${medication.id}`}
                            className="mt-1 min-h-10 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3 text-sm font-bold"
                          />
                        </label>
                        <label className="text-[10px] font-extrabold tracking-wider text-[hsl(var(--muted-foreground))]">
                          DESCRIPTION
                          <input
                            value={editLabel}
                            onChange={(event) => setEditLabel(event.target.value)}
                            className="mt-1 min-h-10 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3 text-sm font-bold"
                          />
                        </label>
                      </div>
                      <label className="mt-3 block text-[10px] font-extrabold tracking-wider text-[hsl(var(--muted-foreground))]">
                        TREATMENT LAST DAY
                        <input
                          type="number"
                          min="1"
                          max="90"
                          value={editDuration}
                          onChange={(event) =>
                            setEditDuration(Number(event.target.value))
                          }
                          className="mt-1 min-h-10 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-3 text-sm font-bold sm:max-w-[180px]"
                        />
                      </label>
                      <div className="mt-4">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-[10px] font-extrabold tracking-wider text-[hsl(var(--muted-foreground))]">
                            TAPER STAGES
                          </span>
                          <button
                            onClick={() =>
                              setEditTaper((stages) => [
                                ...stages,
                                {
                                  from: (stages.at(-1)?.to || 0) + 1,
                                  to: (stages.at(-1)?.to || 0) + 1,
                                  times: 1,
                                },
                              ])
                            }
                            className="flex items-center gap-1 text-[10px] font-extrabold text-[hsl(var(--primary))]"
                          >
                            <Plus size={13} /> Add stage
                          </button>
                        </div>
                        <div className="space-y-2">
                          {editTaper.map((stage, index) => (
                            <div
                              key={`${medication.id}-stage-${index}`}
                              className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2"
                            >
                              {(
                                [
                                  ['FROM DAY', 'from'],
                                  ['TO DAY', 'to'],
                                  ['DOSES / DAY', 'times'],
                                ] as const
                              ).map(([label, key]) => (
                                <label
                                  key={key}
                                  className="text-[9px] font-extrabold tracking-wider text-[hsl(var(--muted-foreground))]"
                                >
                                  {label}
                                  <input
                                    type="number"
                                    min="1"
                                    value={stage[key]}
                                    onChange={(event) =>
                                      updateStage(
                                        index,
                                        key,
                                        Number(event.target.value),
                                      )
                                    }
                                    className="mt-1 min-h-9 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--card))] px-2 text-xs font-bold"
                                  />
                                </label>
                              ))}
                              <button
                                disabled={editTaper.length === 1}
                                onClick={() =>
                                  setEditTaper((stages) =>
                                    stages.filter(
                                      (_, stageIndex) => stageIndex !== index,
                                    ),
                                  )
                                }
                                className="grid size-9 place-items-center rounded-lg border border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))] disabled:opacity-30"
                                aria-label="Remove taper stage"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button
                          onClick={saveMedication}
                          data-testid={`button-save-medication-${medication.id}`}
                          className="min-h-10 flex-1 rounded-lg bg-[hsl(var(--primary))] px-3 text-xs font-extrabold text-white"
                        >
                          Save medication
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          data-testid={`button-cancel-medication-${medication.id}`}
                          className="grid size-10 place-items-center rounded-lg border border-[hsl(var(--border))]"
                          aria-label="Cancel editing"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button
              onClick={() => {
                const missing = seedMeds.find(
                  (seed) =>
                    !state.medications.some((medication) => medication.id === seed.id),
                );
                if (missing)
                  update({ medications: [...state.medications, missing] });
              }}
              disabled={state.medications.length >= seedMeds.length}
              data-testid="button-add-medication"
              className="mt-5 flex min-h-11 items-center gap-2 rounded-xl border border-[hsl(var(--border))] px-4 text-xs font-extrabold text-[hsl(var(--primary))] disabled:opacity-40"
            >
              <Plus size={15} />
              Add a removed medication
            </button>
            <p className="mt-4 flex gap-2 rounded-xl bg-[hsl(var(--accent))]/15 p-3 text-xs leading-relaxed text-[hsl(var(--accent-foreground))]">
              <Info size={14} className="mt-0.5 shrink-0" />
              Medication names and taper instructions come from your
              ophthalmologist. Ask them before making changes.
            </p>
          </SettingsCard>
          <SettingsCard
            title="Reminders"
            description="A quiet nudge, only if your browser allows it."
          >
            <div className="flex items-center gap-4">
              <div className="grid size-11 place-items-center rounded-xl bg-[hsl(var(--secondary))] text-[hsl(var(--primary))]">
                <Bell size={20} />
              </div>
              <div className="flex-1">
                <strong className="block text-sm">Browser notifications</strong>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">
                  {permission === 'granted'
                    ? 'Reminders are allowed on this device.'
                    : permission === 'denied'
                      ? 'Notifications are blocked in browser settings.'
                      : permission === 'unsupported'
                        ? 'This browser does not support reminders.'
                        : 'Not enabled yet.'}
                </span>
              </div>
              <button
                onClick={requestNotifications}
                disabled={
                  permission === 'granted' ||
                  permission === 'denied' ||
                  permission === 'unsupported'
                }
                data-testid="button-enable-notifications"
                className="min-h-11 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 text-xs font-extrabold text-[hsl(var(--primary))] disabled:opacity-50"
              >
                {permission === 'granted' ? 'Enabled' : 'Allow reminders'}
              </button>
            </div>
          </SettingsCard>
          <SettingsCard
            title="Setup controls"
            description="Start fresh if your care plan has changed."
          >
            <button
              onClick={() => {
                if (window.confirm('Reset this tracker and return to setup?')) {
                  reset();
                  setLocation('/setup');
                }
              }}
              data-testid="button-reset-tracker"
              className="flex min-h-11 items-center gap-2 rounded-xl border border-[hsl(var(--destructive))]/30 px-4 text-xs font-extrabold text-[hsl(var(--destructive))] hover:bg-[hsl(var(--destructive))]/10"
            >
              <RotateCcw size={15} />
              Reset and start over
            </button>
          </SettingsCard>
        </div>
      </div>
    </Shell>
  );
}

function SetupPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state, update } = tracker;
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(state.surgeryDate);
  const [wake, setWake] = useState(state.wakeTime);
  const [bed, setBed] = useState(state.bedTime);
  const [gap, setGap] = useState(true);
  useEffect(() => {
    if (state.setupComplete) setLocation('/');
  }, [state.setupComplete, setLocation]);
  const finish = () => {
    update({
      setupComplete: true,
      surgeryDate: date,
      wakeTime: wake,
      bedTime: bed,
      gapMinutes: 15,
    });
    setLocation('/');
  };
  return (
    <Shell setup>
      <div className="mx-auto flex min-h-[100dvh] max-w-[1060px] flex-col px-5 py-8 md:px-10 md:py-12">
        <Brand />
        <div className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-24">
          <div className="fade-up">
            <div className="mb-6 grid size-16 place-items-center rounded-[22px] bg-[hsl(var(--accent))] text-[hsl(var(--accent-foreground))] shadow-[var(--shadow-md)]">
              <Eye size={31} />
            </div>
            <p className="mb-3 text-[11px] font-extrabold uppercase tracking-[.2em] text-[hsl(var(--primary))]">
              Welcome to clearview
            </p>
            <h1 className="m-0 max-w-md text-[clamp(2.7rem,7vw,5rem)] font-extrabold leading-[.95] tracking-[-.08em]">
              A little less to remember.
            </h1>
            <p className="mt-6 max-w-sm text-base leading-relaxed text-[hsl(var(--muted-foreground))]">
              Let’s set up a calm, clear rhythm for the days after your LASIK
              surgery.
            </p>
            <div className="mt-8 flex gap-2">
              <span
                className={`h-1.5 w-12 rounded-full ${
                  step === 1
                    ? 'bg-[hsl(var(--primary))]'
                    : 'bg-[hsl(var(--secondary))]'
                }`}
              />
              <span
                className={`h-1.5 w-12 rounded-full ${
                  step === 2
                    ? 'bg-[hsl(var(--primary))]'
                    : 'bg-[hsl(var(--secondary))]'
                }`}
              />
            </div>
          </div>
          <div className="fade-up-2 rounded-[1.5rem] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 shadow-[var(--shadow-md)] md:p-8">
            {step === 1 ? (
              <>
                <p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">
                  Step 1 of 2
                </p>
                <h2 className="m-0 mt-2 text-2xl font-extrabold tracking-[-.05em]">
                  Set your daily window
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">
                  We’ll place doses between these hours and keep at least 15
                  minutes between different drops.
                </p>
                <div className="mt-7 space-y-4">
                  <Field label="SURGERY DATE" type="date" value={date} onChange={setDate} testId="input-setup-date" />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="WAKE UP" type="time" value={wake} onChange={setWake} testId="input-setup-wake" />
                    <Field label="BEDTIME" type="time" value={bed} onChange={setBed} testId="input-setup-bed" />
                  </div>
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-4">
                    <input
                      type="checkbox"
                      checked={gap}
                      onChange={(event) => setGap(event.target.checked)}
                      data-testid="input-confirm-gap"
                      className="mt-0.5 size-4 accent-[hsl(var(--primary))]"
                    />
                    <span>
                      <strong className="block text-sm">
                        Confirm 15-minute separation
                      </strong>
                      <small className="mt-1 block text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">
                        Different drops will never be scheduled closer than 15
                        minutes apart.
                      </small>
                    </span>
                  </label>
                </div>
                <button
                  onClick={() => setStep(2)}
                  disabled={!date || !wake || !bed || !gap}
                  data-testid="button-continue-setup"
                  className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[hsl(var(--primary))] text-sm font-extrabold text-white disabled:opacity-50"
                >
                  Review your drops <ChevronRight size={17} />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setStep(1)}
                  data-testid="button-back-setup"
                  className="mb-5 flex items-center gap-1 text-xs font-extrabold text-[hsl(var(--primary))]"
                >
                  Back
                </button>
                <p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">
                  Step 2 of 2
                </p>
                <h2 className="m-0 mt-2 text-2xl font-extrabold tracking-[-.05em]">
                  Confirm your drops
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">
                  We’ve loaded the six medications from your recovery plan.
                </p>
                <div className="mt-6 divide-y divide-[hsl(var(--border))] rounded-xl border border-[hsl(var(--border))] px-4">
                  {seedMeds.map((medication) => (
                    <div key={medication.id} className="flex items-center gap-3 py-3">
                      <span
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: medication.color }}
                      />
                      <span className="flex-1 text-sm font-extrabold">
                        {medication.name}
                      </span>
                      <span className="text-[10px] font-bold text-[hsl(var(--muted-foreground))]">
                        {medication.taper[0].times}× · {medication.duration} days
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex gap-3 rounded-xl bg-[hsl(var(--secondary))]/70 p-4 text-xs leading-relaxed text-[hsl(var(--secondary-foreground))]">
                  <ShieldCheck size={16} className="shrink-0" />
                  <span>
                    <strong>Spacing is on.</strong> Your doses will be spread
                    across {formatTime(wake)} to {formatTime(bed)}.
                  </span>
                </div>
                <button
                  onClick={finish}
                  data-testid="button-finish-setup"
                  className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[hsl(var(--primary))] text-sm font-extrabold text-white"
                >
                  <Check size={17} />
                  Start my recovery plan
                </button>
              </>
            )}
          </div>
        </div>
        <p className="text-center text-[11px] leading-relaxed text-[hsl(var(--muted-foreground))]">
          Your information stays on this device.{' '}
          <Link href="/settings" className="font-bold text-[hsl(var(--primary))]">
            Privacy and settings
          </Link>
        </p>
      </div>
    </Shell>
  );
}

function Field({
  label,
  type,
  value,
  onChange,
  testId,
}: {
  label: string;
  type: string;
  value: string;
  onChange: (value: string) => void;
  testId: string;
}) {
  return (
    <label className="block text-xs font-extrabold text-[hsl(var(--muted-foreground))]">
      {label}
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        data-testid={testId}
        className="mt-2 block min-h-12 w-full rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-4 text-sm font-bold text-[hsl(var(--foreground))] outline-none focus:border-[hsl(var(--primary))]"
      />
    </label>
  );
}

function Router() {
  const tracker = useTracker();
  const [location] = useLocation();
  return (
    <ErrorBoundary resetKey={location}>
      <Switch>
        <Route path="/setup">
          <SetupPage tracker={tracker} />
        </Route>
        <Route path="/calendar">
          <CalendarPage tracker={tracker} />
        </Route>
        <Route path="/plan">
          <PlanPage tracker={tracker} />
        </Route>
        <Route path="/settings">
          <SettingsPage tracker={tracker} />
        </Route>
        <Route path="/">
          {tracker.state.setupComplete ? (
            <TodayPage tracker={tracker} />
          ) : (
            <SetupPage tracker={tracker} />
          )}
        </Route>
        <Route component={NotFound} />
      </Switch>
    </ErrorBoundary>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;