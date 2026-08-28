import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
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
  Sunrise,
  TimerReset,
  Trash2,
  Utensils,
  X,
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
  kind: 'eye' | 'oral';
  duration: number | null;
  taper: TaperStage[];
  morning: boolean;
  evening: boolean;
  doseMorning: string;
  doseEvening: string;
  instructions: string;
};
type Dose = {
  id: string;
  medicationId: string;
  medication: Medication;
  time: string;
  index: number;
  day: number;
  section: 'morning' | 'eye' | 'evening';
  doseText: string;
};
type RecordMap = Record<string, { takenAt: string }>;
type AppState = {
  setupComplete: boolean;
  surgeryDate: string;
  wakeTime: string;
  bedTime: string;
  gapMinutes: number;
  morningDelay: number;
  confirmGap: boolean;
  medications: Medication[];
  records: RecordMap;
  snoozed: Record<string, string>;
};

const DEFAULT_INSTRUCTION =
  "Not specified — follow your prescription or doctor's instructions.";

const eyeSeeds: Medication[] = [
  {
    id: 'optheez',
    name: 'Optheez',
    label: 'Lubricating eye drop',
    color: '#e2a93b',
    kind: 'eye',
    duration: 30,
    taper: [{ from: 1, to: 30, times: 7 }],
    morning: false,
    evening: false,
    doseMorning: '1 eye-drop dose',
    doseEvening: '1 eye-drop dose',
    instructions: '',
  },
  {
    id: 'moxi',
    name: 'Moxifloxacin',
    label: 'Antibiotic eye drop',
    color: '#168f86',
    kind: 'eye',
    duration: 20,
    taper: [
      { from: 1, to: 4, times: 6 },
      { from: 5, to: 8, times: 5 },
      { from: 9, to: 12, times: 4 },
      { from: 13, to: 16, times: 3 },
      { from: 17, to: 20, times: 2 },
    ],
    morning: false,
    evening: false,
    doseMorning: '1 eye-drop dose',
    doseEvening: '1 eye-drop dose',
    instructions: '',
  },
  {
    id: 'eyebradex',
    name: 'Eyebradex',
    label: 'Anti-inflammatory eye drop',
    color: '#d86f5c',
    kind: 'eye',
    duration: 20,
    taper: [
      { from: 1, to: 4, times: 6 },
      { from: 5, to: 8, times: 5 },
      { from: 9, to: 12, times: 4 },
      { from: 13, to: 16, times: 3 },
      { from: 17, to: 20, times: 2 },
    ],
    morning: false,
    evening: false,
    doseMorning: '1 eye-drop dose',
    doseEvening: '1 eye-drop dose',
    instructions: '',
  },
  {
    id: 'loteprednol',
    name: 'Loteprednol',
    label: 'Steroid eye drop',
    color: '#6876d7',
    kind: 'eye',
    duration: 30,
    taper: [
      { from: 1, to: 10, times: 4 },
      { from: 11, to: 20, times: 3 },
      { from: 21, to: 30, times: 2 },
    ],
    morning: false,
    evening: false,
    doseMorning: '1 eye-drop dose',
    doseEvening: '1 eye-drop dose',
    instructions: '',
  },
  {
    id: 'nafamine',
    name: 'Nafamine',
    label: 'Anti-inflammatory eye drop',
    color: '#8966aa',
    kind: 'eye',
    duration: 14,
    taper: [{ from: 1, to: 14, times: 4 }],
    morning: false,
    evening: false,
    doseMorning: '1 eye-drop dose',
    doseEvening: '1 eye-drop dose',
    instructions: '',
  },
  {
    id: 'nepanac',
    name: 'Nepanac',
    label: 'Pain and inflammation eye drop',
    color: '#cb638c',
    kind: 'eye',
    duration: 14,
    taper: [{ from: 1, to: 14, times: 4 }],
    morning: false,
    evening: false,
    doseMorning: '1 eye-drop dose',
    doseEvening: '1 eye-drop dose',
    instructions: '',
  },
];

const oralSeeds: Medication[] = [
  {
    id: 'becefot',
    name: 'BeCeFot',
    label: 'Tablet',
    color: '#d68754',
    kind: 'oral',
    duration: 15,
    taper: [{ from: 1, to: 15, times: 2 }],
    morning: true,
    evening: true,
    doseMorning: '1 tablet',
    doseEvening: '1 tablet',
    instructions: '',
  },
  {
    id: 'danzen',
    name: 'Danzen',
    label: 'Tablet',
    color: '#c65d72',
    kind: 'oral',
    duration: 10,
    taper: [{ from: 1, to: 10, times: 2 }],
    morning: true,
    evening: true,
    doseMorning: '1 tablet',
    doseEvening: '1 tablet',
    instructions: '',
  },
  {
    id: 'mucaine',
    name: 'Mucaine Syrup',
    label: 'Syrup',
    color: '#a67a45',
    kind: 'oral',
    duration: null,
    taper: [{ from: 1, to: 999, times: 2 }],
    morning: true,
    evening: true,
    doseMorning: '2 spoonfuls',
    doseEvening: '2 spoonfuls',
    instructions: '',
  },
  {
    id: 'perlds',
    name: 'Perlds',
    label: 'Tablet',
    color: '#b2644c',
    kind: 'oral',
    duration: null,
    taper: [{ from: 1, to: 999, times: 1 }],
    morning: true,
    evening: false,
    doseMorning: '1 tablet',
    doseEvening: '1 tablet',
    instructions: 'Empty stomach',
  },
  {
    id: 'unnamed-tablets',
    name: 'Unnamed Tablets',
    label: 'Tablet',
    color: '#7e718a',
    kind: 'oral',
    duration: 14,
    taper: [
      { from: 1, to: 7, times: 2 },
      { from: 8, to: 14, times: 2 },
    ],
    morning: true,
    evening: true,
    doseMorning: '3 tablets',
    doseEvening: '3 tablets',
    instructions: '',
  },
];

const seedMeds = [...oralSeeds, ...eyeSeeds];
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
const timeFromMinutes = (minutes: number) => {
  const safe = Math.max(0, Math.round(minutes));
  return `${pad(Math.floor(safe / 60) % 24)}:${pad(safe % 60)}`;
};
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
const timeOnDate = (date: string, time: string) =>
  new Date(`${date}T${time}:00`).getTime();
const formatDuration = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds));
  return `${pad(Math.floor(safe / 3600))}:${pad(Math.floor((safe % 3600) / 60))}:${pad(
    safe % 60,
  )}`;
};
const cloneMedication = (med: Partial<Medication>, fallback: Medication): Medication => ({
  ...fallback,
  ...med,
  taper: med.taper?.length ? med.taper : fallback.taper,
  duration: med.duration === undefined ? fallback.duration : med.duration,
  kind: med.kind === 'oral' ? 'oral' : fallback.kind,
  morning: med.morning ?? fallback.morning,
  evening: med.evening ?? fallback.evening,
  doseMorning: med.doseMorning || fallback.doseMorning,
  doseEvening: med.doseEvening || fallback.doseEvening,
  instructions: med.instructions ?? fallback.instructions,
});

const defaultState = (): AppState => ({
  setupComplete: false,
  surgeryDate: currentDateKey(),
  wakeTime: '07:00',
  bedTime: '22:00',
  gapMinutes: 15,
  morningDelay: 15,
  confirmGap: true,
  medications: seedMeds,
  records: {},
  snoozed: {},
});

function useTracker() {
  const [state, setState] = useState<AppState>(() => {
    const fallback = defaultState();
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Partial<AppState>;
      const oldMeds = Array.isArray(stored.medications) ? stored.medications : [];
      const medications = seedMeds.map((seed) => {
        const existing = oldMeds.find((med) => med.id === seed.id);
        return existing ? cloneMedication(existing, seed) : seed;
      });
      oldMeds.forEach((med) => {
        if (med.id && !medications.some((item) => item.id === med.id)) {
          medications.push(cloneMedication(med, {
            ...seedMeds[0],
            id: med.id,
            name: med.name || 'Medication',
          }));
        }
      });
      return {
        ...fallback,
        ...stored,
        medications,
        records: stored.records || {},
        snoozed: stored.snoozed || {},
        morningDelay: typeof stored.morningDelay === 'number' ? stored.morningDelay : 15,
        gapMinutes: typeof stored.gapMinutes === 'number' ? stored.gapMinutes : 15,
        confirmGap: stored.confirmGap !== false,
      };
    } catch {
      return fallback;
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
    const bed = Math.max(start + 60, parseTime(state.bedTime));
    const activeOral = state.medications.filter(
      (med) =>
        med.kind === 'oral' &&
        (med.duration === null || day <= med.duration) &&
        med.taper.some((stage) => day >= stage.from && day <= stage.to),
    );
    const morning = activeOral.filter((med) => med.morning);
    const evening = activeOral.filter((med) => med.evening);
    const oralSlot = 5;
    const morningEnd = start + Math.max(0, morning.length - 1) * oralSlot;
    const eveningStart = bed - Math.max(0, evening.length - 1) * oralSlot;
    const eyeStart = morningEnd + state.morningDelay;
    const eyeEnd = Math.max(eyeStart, eveningStart - 1);
    const oralDoses: Dose[] = [];
    morning.forEach((med, index) => {
      const stage = med.taper.find((item) => day >= item.from && day <= item.to);
      const doseText =
        med.id === 'unnamed-tablets'
          ? day <= 7
            ? '3 tablets'
            : '2 tablets'
          : med.doseMorning;
      oralDoses.push({
        id: `${date}-${med.id}-morning`,
        medicationId: med.id,
        medication: med,
        time: timeFromMinutes(start + index * oralSlot),
        index: stage?.times || 1,
        day,
        section: 'morning',
        doseText,
      });
    });
    evening.forEach((med, index) => {
      const stage = med.taper.find((item) => day >= item.from && day <= item.to);
      const doseText =
        med.id === 'unnamed-tablets'
          ? day <= 7
            ? '3 tablets'
            : '2 tablets'
          : med.doseEvening;
      oralDoses.push({
        id: `${date}-${med.id}-evening`,
        medicationId: med.id,
        medication: med,
        time: timeFromMinutes(eveningStart + index * oralSlot),
        index: stage?.times || 1,
        day,
        section: 'evening',
        doseText,
      });
    });

    const eyeMeds = state.medications.flatMap((med) => {
      if (med.kind !== 'eye') return [];
      const phase = med.taper.find((stage) => day >= stage.from && day <= stage.to);
      return phase
        ? [{ med, times: Math.max(1, phase.times) }]
        : [];
    });
    const eyeTotal = eyeMeds.reduce((sum, item) => sum + item.times, 0);
    const eyeDoses: Dose[] = [];
    let eyeIndex = 0;
    for (let round = 0; round < Math.max(...eyeMeds.map((item) => item.times), 0); round += 1) {
      eyeMeds.forEach(({ med, times }) => {
        if (round >= times) return;
        const raw =
          eyeTotal <= 1
            ? eyeStart
            : eyeStart + ((eyeEnd - eyeStart) * eyeIndex) / (eyeTotal - 1);
        const previous = eyeDoses[eyeDoses.length - 1];
        const minimum =
          previous && previous.medicationId !== med.id
            ? parseTime(previous.time) + state.gapMinutes
            : parseTime(previous?.time || timeFromMinutes(raw));
        const planned = Math.max(raw, minimum);
        eyeDoses.push({
          id: `${date}-${med.id}-${round}`,
          medicationId: med.id,
          medication: med,
          time: timeFromMinutes(planned),
          index: round,
          day,
          section: 'eye',
          doseText: med.doseMorning,
        });
        eyeIndex += 1;
      });
    }
    const planned = [...oralDoses.filter((dose) => dose.section === 'morning'), ...eyeDoses, ...oralDoses.filter((dose) => dose.section === 'evening')].sort(
      (a, b) => parseTime(a.time) - parseTime(b.time) || a.id.localeCompare(b.id),
    );
    return planned.map((dose) => {
      const snoozedUntil = state.snoozed[dose.id];
      if (!snoozedUntil) return dose;
      const snoozedDate = new Date(snoozedUntil);
      return {
        ...dose,
        time: timeFromMinutes(
          Math.max(parseTime(dose.time), snoozedDate.getHours() * 60 + snoozedDate.getMinutes()),
        ),
      };
    }).sort((a, b) => parseTime(a.time) - parseTime(b.time) || a.id.localeCompare(b.id));
  };

  const takeDose = (dose: Dose) => {
    setState((current) => ({
      ...current,
      records: current.records[dose.id]
        ? current.records
        : { ...current.records, [dose.id]: { takenAt: new Date().toISOString() } },
      snoozed: Object.fromEntries(
        Object.entries(current.snoozed).filter(([id]) => id !== dose.id),
      ),
    }));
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
    <Link href="/" className="flex items-center gap-3 no-underline" data-testid="link-brand">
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
      <ShieldCheck className="mt-0.5 shrink-0 text-[hsl(var(--primary))]" size={16} />
      <span>
        <strong className="text-[hsl(var(--foreground))]">A gentle reminder.</strong>{' '}
        Follow the medication schedule provided by your ophthalmologist. This tracker does not replace medical advice.
      </span>
    </div>
  );
}

function Shell({ children, setup }: { children: ReactNode; setup?: boolean }) {
  const [location] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const nav = [
    { href: '/', label: 'Today', icon: Sunrise },
    { href: '/calendar', label: 'Calendar', icon: CalendarDays },
    { href: '/plan', label: 'Your plan', icon: TimerReset },
    { href: '/settings', label: 'Settings', icon: Settings2 },
  ];
  if (setup) return <main className="app-noise min-h-[100dvh] bg-[hsl(var(--background))]">{children}</main>;
  return (
    <div className="app-noise min-h-[100dvh] bg-[hsl(var(--background))]">
      <aside className="fixed inset-y-0 left-0 hidden w-[228px] flex-col border-r border-[hsl(var(--border))] bg-[hsl(var(--sidebar))] p-6 text-[hsl(var(--sidebar-foreground))] lg:flex">
        <Brand />
        <div className="mt-16 space-y-2">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} data-testid={`link-nav-${label.toLowerCase().replace(' ', '-')}`} className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${location === href ? 'bg-white/12 text-white' : 'text-white/65 hover:bg-white/8 hover:text-white'}`}>
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </div>
        <div className="mt-auto rounded-2xl border border-white/10 bg-white/6 p-4 text-xs leading-relaxed text-white/65">
          <Eye size={17} className="mb-3 text-[hsl(var(--accent))]" />
          <p className="m-0">Small steps, steady healing. Your plan stays on this device.</p>
        </div>
      </aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[hsl(var(--border))] bg-[hsl(var(--background))]/95 px-5 py-4 backdrop-blur lg:hidden">
        <Brand />
        <button onClick={() => setMenuOpen((open) => !open)} className="focus-ring grid size-11 place-items-center rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]" data-testid="button-open-menu" aria-label="Open menu">
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
        {menuOpen && (
          <div className="absolute inset-x-4 top-[70px] rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-2 shadow-[var(--shadow-md)]">
            {nav.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center gap-3 rounded-xl px-4 text-sm font-bold" data-testid={`link-menu-${label.toLowerCase().replace(' ', '-')}`}>
                <Icon size={18} className="text-[hsl(var(--primary))]" /> {label}
              </Link>
            ))}
          </div>
        )}
      </header>
      <main className="pb-24 lg:ml-[228px] lg:pb-0">{children}<SafetyNotice /></main>
      <nav className="fixed inset-x-0 bottom-0 z-20 grid h-[72px] grid-cols-4 border-t border-[hsl(var(--border))] bg-[hsl(var(--card))]/95 px-2 backdrop-blur lg:hidden">
        {nav.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} data-testid={`link-bottom-${label.toLowerCase().replace(' ', '-')}`} className={`flex flex-col items-center justify-center gap-1 text-[10px] font-bold ${location === href ? 'text-[hsl(var(--primary))]' : 'text-[hsl(var(--muted-foreground))]'}`}>
            <Icon size={19} /><span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="mb-2 flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[.18em] text-[hsl(var(--primary))]">
          <span className="size-1.5 rounded-full bg-[hsl(var(--accent))]" />{eyebrow}
        </p>
        <h1 className="m-0 text-[clamp(2rem,5vw,3.2rem)] font-extrabold leading-[1.04] tracking-[-.06em]">{title}</h1>
      </div>
      {children}
    </div>
  );
}

function ProgressRing({ value, size = 150 }: { value: number; size?: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="size-full">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="hsl(var(--secondary))" strokeWidth="10" />
        <circle cx="60" cy="60" r={radius} fill="none" stroke="hsl(var(--accent))" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${circumference * value} ${circumference}`} className="ring-progress transition-all duration-700" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <strong className="block text-3xl font-extrabold tracking-[-.07em]">{Math.round(value * 100)}<sup className="text-base">%</sup></strong>
        <span className="block text-[10px] font-bold uppercase tracking-widest text-white/55">complete</span>
      </div>
    </div>
  );
}

function statusFor(dose: Dose, records: RecordMap, now: number) {
  if (records[dose.id]) return 'taken';
  if (now >= timeOnDate(currentDateKey(), dose.time)) return 'overdue';
  return 'upcoming';
}

function DoseCard({
  dose,
  record,
  now,
  locked,
  onTake,
  onSnooze,
}: {
  dose: Dose;
  record?: { takenAt: string };
  now: number;
  locked: boolean;
  onTake: () => void;
  onSnooze: () => void;
}) {
  const [open, setOpen] = useState(false);
  const status = record ? 'taken' : statusFor(dose, {}, now);
  return (
    <div className={`relative overflow-hidden rounded-2xl border bg-[hsl(var(--card))] p-4 shadow-[var(--shadow-sm)] ${record ? 'border-[hsl(var(--primary))]/30 bg-[hsl(var(--primary))]/[.045]' : status === 'overdue' ? 'border-[hsl(var(--destructive))]/45 bg-[hsl(var(--destructive))]/[.045]' : 'border-[hsl(var(--border))]'}`} data-testid={`card-dose-${dose.id}`}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: dose.medication.color }} />
      <div className="flex items-center gap-3 pl-1">
        <div className="grid size-12 shrink-0 place-items-center rounded-xl text-sm font-extrabold" style={{ backgroundColor: `${dose.medication.color}1c`, color: dose.medication.color }}>
          {record ? <Check size={22} strokeWidth={3} /> : dose.medication.kind === 'oral' ? <Utensils size={19} /> : <Eye size={19} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-base font-extrabold">{dose.medication.name}</h3>
            <span className={`rounded-full px-2 py-1 text-[9px] font-extrabold uppercase tracking-wider ${record ? 'bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]' : status === 'overdue' ? 'bg-[hsl(var(--destructive))]/10 text-[hsl(var(--destructive))]' : 'bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))]'}`}>
              {record ? 'Taken' : status}
            </span>
          </div>
          <p className="m-0 mt-1 text-sm font-semibold text-[hsl(var(--muted-foreground))]">{dose.doseText}</p>
        </div>
        <time className="font-mono text-sm font-medium text-[hsl(var(--muted-foreground))]">{formatTime(dose.time)}</time>
      </div>
      <p className="mt-3 flex items-start gap-2 pl-[60px] text-xs font-bold text-[hsl(var(--accent-foreground))]"><Info size={14} className="mt-0.5 shrink-0" />{dose.medication.instructions || DEFAULT_INSTRUCTION}</p>
      {!record ? (
        <div className="mt-4 flex gap-2 pl-[60px]">
          <button onClick={onTake} data-testid={`button-take-${dose.id}`} className="focus-ring flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-3 text-sm font-extrabold text-white transition-transform hover:scale-[1.01] active:scale-[.98]"><Check size={17} />TAKEN NOW</button>
          <button onClick={onSnooze} data-testid={`button-snooze-${dose.id}`} className="focus-ring flex min-h-12 items-center justify-center gap-1 rounded-xl border border-[hsl(var(--border))] px-3 text-[11px] font-extrabold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--secondary))]"><Bell size={15} />SNOOZE</button>
        </div>
      ) : (
        <div className="mt-3 flex items-center justify-between border-t border-[hsl(var(--border))]/60 pt-3 pl-[60px]">
          <span className="text-xs font-semibold text-[hsl(var(--muted-foreground))]">Recorded at {formatTime(new Date(record.takenAt).toTimeString().slice(0, 5))}</span>
          <button onClick={() => setOpen((value) => !value)} data-testid={`button-dose-details-${dose.id}`} className="focus-ring rounded px-1 text-xs font-extrabold text-[hsl(var(--primary))]">{open ? 'Hide' : 'Details'}</button>
        </div>
      )}
      {locked && !record && <div className="mt-3 flex items-center gap-2 pl-[60px] text-xs font-semibold text-[hsl(var(--accent-foreground))]"><LockKeyhole size={14} />{dose.medication.kind === 'eye' ? '15-minute eye-drop gap in progress. TAKEN NOW remains available.' : 'Spacing guidance in progress.'}</div>}
      {open && <div className="mt-3 rounded-xl bg-[hsl(var(--secondary))]/60 p-3 text-xs leading-relaxed text-[hsl(var(--secondary-foreground))]">Dose recorded permanently in your history. Do not double a missed dose.</div>}
    </div>
  );
}

function MedicationCounter({ medication, doses, records }: { medication: Medication; doses: Dose[]; records: RecordMap }) {
  const completed = doses.filter((dose) => records[dose.id]).length;
  return (
    <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 shadow-[var(--shadow-sm)]" data-testid={`counter-${medication.id}`}>
      <div className="flex items-center gap-3">
        <span className="size-3 rounded-full" style={{ backgroundColor: medication.color }} />
        <div className="min-w-0 flex-1"><h3 className="m-0 text-sm font-extrabold">{medication.name}</h3><p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">{completed} / {doses.length} doses taken today</p></div>
        <strong className="font-mono text-sm text-[hsl(var(--primary))]">{completed}/{doses.length}</strong>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {doses.map((dose) => <span key={dose.id} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] font-bold ${records[dose.id] ? 'bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]' : 'bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))]'}`}>{records[dose.id] ? <Check size={11} /> : <Clock3 size={11} />}{formatTime(dose.time)}</span>)}
        {doses.length === 0 && <span className="text-xs text-[hsl(var(--muted-foreground))]">Finished for this recovery day.</span>}
      </div>
    </section>
  );
}

function TimerCard({ dose, now, blockedUntil, complete }: { dose?: Dose; now: number; blockedUntil?: number; complete: boolean }) {
  if (!dose || complete) {
    return (
      <section className="fade-up mb-7 overflow-hidden rounded-[1.5rem] bg-[hsl(var(--sidebar))] p-6 text-white shadow-[var(--shadow-hero)] md:p-9" data-testid="card-next-medication">
        <p className="m-0 text-xs font-extrabold uppercase tracking-[.18em] text-[hsl(var(--accent))]">Today is accounted for</p>
        <h2 className="m-0 mt-4 max-w-2xl text-[clamp(2rem,6vw,4rem)] font-extrabold leading-[.98] tracking-[-.08em]">ALL MEDICATIONS COMPLETE FOR TODAY</h2>
        <p className="m-0 mt-4 text-base font-semibold text-white/65">Next medication: Tomorrow morning</p>
      </section>
    );
  }
  const scheduled = timeOnDate(currentDateKey(), dose.time);
  const effective = blockedUntil && blockedUntil > now ? blockedUntil : scheduled;
  const delta = effective - now;
  const isDue = delta <= 0;
  const overdue = !blockedUntil || blockedUntil <= now ? Math.max(0, now - scheduled) : 0;
  const blocked = Boolean(blockedUntil && blockedUntil > now);
  return (
    <section className="fade-up mb-7 overflow-hidden rounded-[1.5rem] bg-[hsl(var(--sidebar))] p-6 text-white shadow-[var(--shadow-hero)] md:p-9" data-testid="card-next-medication">
      <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="m-0 text-sm font-extrabold uppercase tracking-[.2em] text-[hsl(var(--accent))]">NEXT MEDICATION</p>
          <h2 className="m-0 mt-4 text-[clamp(2rem,6vw,4rem)] font-extrabold leading-none tracking-[-.07em]" data-testid="text-next-medication">{dose.medication.name}</h2>
          <p className="m-0 mt-3 text-lg font-semibold text-white/70" data-testid="text-next-dose">{dose.doseText}</p>
          <p className="m-0 mt-2 text-sm font-bold text-white/55">Scheduled {formatTime(dose.time)}</p>
        </div>
        <div className="md:text-right">
          <p className={`m-0 text-sm font-extrabold uppercase tracking-[.14em] ${isDue ? 'text-[hsl(var(--accent))]' : 'text-white/55'}`} data-testid="status-next-medication">
            {blocked ? '15-minute eye-drop gap in progress' : isDue ? overdue > 0 ? `OVERDUE BY ${formatDuration(overdue / 1000)}` : 'DUE NOW' : 'DUE IN'}
          </p>
          <strong className="timer-digits mt-2 block text-[clamp(3.3rem,13vw,7rem)] font-medium leading-none text-[hsl(var(--accent))]" data-testid="text-countdown">
            {blocked ? formatDuration((effective - now) / 1000) : isDue && overdue > 0 ? formatDuration(overdue / 1000) : formatDuration(Math.abs(delta) / 1000)}
          </strong>
          {blocked && <p className="m-0 mt-2 text-sm font-semibold text-white/65">TAKEN NOW is available if you already administered it.</p>}
        </div>
      </div>
    </section>
  );
}

function SectionHeading({ eyebrow, title, count }: { eyebrow: string; title: string; count?: string }) {
  return <div className="mb-4 flex items-end justify-between"><div><p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--primary))]">{eyebrow}</p><h2 className="m-0 mt-1 text-2xl font-extrabold tracking-[-.05em]">{title}</h2></div>{count && <span className="font-mono text-xs text-[hsl(var(--muted-foreground))]">{count}</span>}</div>;
}

function TransitionBanner({ type, complete, nextTime }: { type: 'morning' | 'eye'; complete: boolean; nextTime?: string }) {
  if (!complete) return null;
  return <div className="mb-4 flex items-center gap-3 rounded-xl border border-[hsl(var(--primary))]/20 bg-[hsl(var(--primary))]/[.07] px-4 py-3 text-sm font-extrabold text-[hsl(var(--primary))]" data-testid={`status-${type}-complete`}><Check size={18} />{type === 'morning' ? 'Morning medicines complete' : 'Eye drops complete for today'}<span className="ml-auto text-xs font-bold text-[hsl(var(--muted-foreground))]">{type === 'morning' ? `Next: First eye drop${nextTime ? ` at ${formatTime(nextTime)}` : ''}` : 'Next: Evening medicines'}</span></div>;
}

function TodayPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state, dosesFor, takeDose, snoozeDose } = tracker;
  const today = currentDateKey();
  const [now, setNow] = useState(Date.now());
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  const doses = useMemo(() => dosesFor(today), [state, today]);
  const morning = doses.filter((dose) => dose.section === 'morning');
  const eye = doses.filter((dose) => dose.section === 'eye');
  const evening = doses.filter((dose) => dose.section === 'evening');
  const takenCount = doses.filter((dose) => state.records[dose.id]).length;
  const allComplete = doses.length > 0 && takenCount === doses.length;
  const lastEye = [...eye].filter((dose) => state.records[dose.id]).sort((a, b) => new Date(state.records[b.id].takenAt).getTime() - new Date(state.records[a.id].takenAt).getTime())[0];
  const blockedUntil = lastEye ? new Date(state.records[lastEye.id].takenAt).getTime() + state.gapMinutes * 60000 : undefined;
  const next = doses.find((dose) => !state.records[dose.id]);
  const blockedForNext = next?.section === 'eye' && lastEye && lastEye.medicationId !== next.medicationId && blockedUntil && blockedUntil > now ? blockedUntil : undefined;
  const gapEndedForNext = next?.section === 'eye' && lastEye && lastEye.medicationId !== next.medicationId && blockedUntil && blockedUntil <= now ? blockedUntil : undefined;
  const overdue = doses.filter((dose) => !state.records[dose.id] && timeOnDate(today, dose.time) < now);
  const isLocked = (dose: Dose) => dose.section === 'eye' && Boolean(lastEye && lastEye.medicationId !== dose.medicationId && blockedUntil && blockedUntil > now);
  const take = (dose: Dose) => {
    takeDose(dose);
    setNotice(dose.section === 'eye' ? `${dose.medication.name} recorded. The next eye drop is scheduled with the ${state.gapMinutes}-minute gap guidance.` : `${dose.medication.name} recorded.`);
    window.setTimeout(() => setNotice(''), 3000);
  };
  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !next) return;
    const dueAt = blockedForNext || timeOnDate(today, next.time);
    if (now >= dueAt) {
      const key = `clearview-reminder-${next.id}-${dueAt}`;
      if (!sessionStorage.getItem(key)) {
        const overdueNow = now > timeOnDate(today, next.time);
        new Notification(overdueNow ? `${next.medication.name} is overdue.` : `${next.medication.name} is due now.`, { body: overdueNow ? 'It is still not marked as taken. Do not double up.' : `Your scheduled ${formatTime(next.time)} medication is due now.` });
        sessionStorage.setItem(key, 'sent');
      }
    }
    if (gapEndedForNext) {
      const gapKey = `clearview-gap-${next.id}-${gapEndedForNext}`;
      if (!sessionStorage.getItem(gapKey)) {
        new Notification('15-minute eye-drop gap complete.', {
          body: `${next.medication.name} is next.`,
        });
        sessionStorage.setItem(gapKey, 'sent');
      }
    }
  }, [now, next, blockedForNext, gapEndedForNext, today]);
  const renderDose = (dose: Dose) => <DoseCard key={dose.id} dose={dose} record={state.records[dose.id]} now={now} locked={isLocked(dose)} onTake={() => take(dose)} onSnooze={() => snoozeDose(dose)} />;
  return (
    <Shell>
      <div className="mx-auto max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
        <PageIntro eyebrow={`Day ${dayNumber(state.surgeryDate)} recovery plan`} title="Take it one dose at a time."><div className="flex items-center gap-2 text-right text-xs font-semibold text-[hsl(var(--muted-foreground))]"><CalendarDays size={15} />{formatDate(today, { weekday: 'long', month: 'short', day: 'numeric' })}</div></PageIntro>
        <TimerCard dose={next} now={now} blockedUntil={blockedForNext} complete={allComplete} />
        {notice && <div className="mb-5 flex items-center gap-3 rounded-xl border border-[hsl(var(--accent))]/50 bg-[hsl(var(--accent))]/15 px-4 py-3 text-sm font-bold text-[hsl(var(--accent-foreground))]" role="alert" data-testid="status-dose-recorded"><Check size={17} />{notice}<button className="ml-auto" onClick={() => setNotice('')} aria-label="Dismiss message"><X size={16} /></button></div>}
        {overdue.length > 0 && <section className="mb-7 rounded-2xl border border-[hsl(var(--destructive))]/25 bg-[hsl(var(--destructive))]/[.06] p-5"><div className="flex items-start gap-3"><CircleAlert size={19} className="mt-0.5 text-[hsl(var(--destructive))]" /><div><h2 className="m-0 text-lg font-extrabold">{overdue.length} dose{overdue.length > 1 ? 's' : ''} overdue</h2><p className="m-0 mt-1 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">Do not double up or catch up. Take the next dose when appropriate or check with your ophthalmologist.</p></div></div></section>}
        <section className="mb-7 overflow-hidden rounded-[1.5rem] bg-[hsl(var(--sidebar))] p-6 text-white shadow-[var(--shadow-md)] md:flex md:items-center md:justify-between md:p-8" data-testid="section-todays-progress">
          <div><p className="m-0 text-xs font-bold uppercase tracking-[.16em] text-white/55">Today’s progress</p><h2 className="m-0 mt-3 text-3xl font-extrabold tracking-[-.06em]">{takenCount} / {doses.length} medications completed</h2><p className="m-0 mt-3 max-w-md text-sm leading-relaxed text-white/65">{allComplete ? 'All medications are recorded for today.' : 'Your morning routine, eye drops, and evening routine are kept in one clear plan.'}</p></div><div className="mt-7 flex items-center gap-6 md:mt-0"><ProgressRing value={doses.length ? takenCount / doses.length : 0} size={144} /><div className="hidden border-l border-white/15 pl-6 md:block"><span className="block text-xs text-white/50">Window</span><strong className="mt-1 block text-sm">{formatTime(state.wakeTime)} — {formatTime(state.bedTime)}</strong></div></div>
        </section>
        <section className="mb-8" data-testid="section-morning-medicines"><SectionHeading eyebrow="First block" title="Morning medicines" count={`${morning.filter((dose) => state.records[dose.id]).length}/${morning.length} taken`} />{morning.length ? <div className="grid gap-3 md:grid-cols-2">{morning.map(renderDose)}</div> : <EmptyState title="No morning medicines today" body="Your configured morning oral routine is complete or has not started yet." />}</section>
        <TransitionBanner type="morning" complete={morning.length > 0 && morning.every((dose) => state.records[dose.id])} nextTime={eye[0]?.time} />
        <section className="mb-8" data-testid="section-eye-drops"><SectionHeading eyebrow="Daytime block" title="Eye drops" count={`${eye.filter((dose) => state.records[dose.id]).length}/${eye.length} taken`} />{eye.length ? <div className="grid gap-3 md:grid-cols-2">{eye.map(renderDose)}</div> : <EmptyState title="No eye drops today" body="No active eye-drop phase was found for this recovery day." />}</section>
        <TransitionBanner type="eye" complete={eye.length === 0 || eye.every((dose) => state.records[dose.id])} />
        <section className="mb-8" data-testid="section-night-medicines"><SectionHeading eyebrow="Last block" title="Night medicines" count={`${evening.filter((dose) => state.records[dose.id]).length}/${evening.length} taken`} />{evening.length ? <div className="grid gap-3 md:grid-cols-2">{evening.map(renderDose)}</div> : <EmptyState title="No evening medicines today" body="Your evening oral routine is complete or has not started yet." />}</section>
        <section className="mb-8" data-testid="section-full-timeline"><SectionHeading eyebrow="Everything, in order" title="Today’s full timeline" count={`${doses.length} scheduled`} /><div className="relative ml-3 border-l-2 border-[hsl(var(--border))] pl-6">{doses.map((dose) => { const record = state.records[dose.id]; const done = Boolean(record); const overdueNow = !done && timeOnDate(today, dose.time) < now; return <div key={dose.id} className="relative mb-4 last:mb-0" data-testid={`timeline-dose-${dose.id}`}><span className={`absolute -left-[33px] top-3 grid size-5 place-items-center rounded-full border-2 border-[hsl(var(--background))] ${done ? 'bg-[hsl(var(--primary))] text-white' : overdueNow ? 'bg-[hsl(var(--destructive))] text-white' : 'bg-[hsl(var(--secondary))] text-[hsl(var(--muted-foreground))]'}`}>{done ? <Check size={12} /> : <Clock3 size={11} />}</span><div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 py-3"><span className="w-20 font-mono text-xs font-bold text-[hsl(var(--muted-foreground))]">{formatTime(dose.time)}</span><strong className="text-sm">{dose.medication.name}</strong><span className="text-xs text-[hsl(var(--muted-foreground))]">{dose.doseText}</span><span className={`ml-auto text-[10px] font-extrabold uppercase tracking-wider ${done ? 'text-[hsl(var(--primary))]' : overdueNow ? 'text-[hsl(var(--destructive))]' : 'text-[hsl(var(--muted-foreground))]'}`}>{done ? 'Taken' : overdueNow ? 'Overdue' : 'Upcoming'}</span></div></div>; })}</div></section>
        <section><SectionHeading eyebrow="Smart counters" title="By medication" /><div className="grid gap-3 md:grid-cols-2">{state.medications.map((medication) => <MedicationCounter key={medication.id} medication={medication} doses={doses.filter((dose) => dose.medicationId === medication.id)} records={state.records} />)}</div></section>
      </div>
    </Shell>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return <div className="rounded-2xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))] p-8 text-center"><div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-[hsl(var(--secondary))] text-[hsl(var(--primary))]"><Eye size={21} /></div><h3 className="m-0 text-lg font-extrabold tracking-[-.03em]">{title}</h3><p className="mx-auto mb-0 mt-2 max-w-sm text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">{body}</p></div>;
}

function CalendarPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state, dosesFor } = tracker;
  const today = currentDateKey();
  const [selected, setSelected] = useState(today);
  const days = Array.from({ length: 30 }, (_, index) => addDays(state.surgeryDate, index));
  const summary = (date: string) => {
    const doses = dosesFor(date);
    const done = doses.filter((dose) => state.records[dose.id]).length;
    const missed = date < today ? Math.max(0, doses.length - done) : 0;
    const actual = doses.filter((dose) => state.records[dose.id]).map((dose) => state.records[dose.id].takenAt).length;
    return { total: doses.length, done, missed, actual, percent: doses.length ? Math.round((done / doses.length) * 100) : 0 };
  };
  const current = summary(selected);
  const totals = days.reduce((all, date) => { const item = summary(date); return { scheduled: all.scheduled + item.total, done: all.done + item.done, missed: all.missed + item.missed }; }, { scheduled: 0, done: 0, missed: 0 });
  const selectedDoses = dosesFor(selected);
  return <Shell><div className="mx-auto max-w-[1120px] px-5 py-8 md:px-8 md:py-12"><PageIntro eyebrow="Recovery map" title="Every dose, accounted for." /><div className="mb-7 grid grid-cols-3 gap-2 md:max-w-xl md:gap-3">{[['Scheduled', totals.scheduled, 'text-[hsl(var(--foreground))]'], ['Taken', totals.done, 'text-[hsl(var(--primary))]'], ['Missed', totals.missed, 'text-[hsl(var(--destructive))]']].map(([label, value, color]) => <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 shadow-[var(--shadow-sm)]" key={label}><span className="block text-[10px] font-extrabold uppercase tracking-widest text-[hsl(var(--muted-foreground))]">{label}</span><strong className={`mt-2 block text-2xl font-extrabold tracking-[-.06em] ${color}`}>{value}</strong></div>)}</div><section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 shadow-[var(--shadow-sm)] md:p-6"><div className="mb-5 flex items-center justify-between"><div><h2 className="m-0 text-lg font-extrabold tracking-[-.04em]">Recovery calendar</h2><p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">Select a day to see scheduled and actual administration times.</p></div><span className="rounded-full bg-[hsl(var(--secondary))] px-3 py-1 text-xs font-extrabold text-[hsl(var(--secondary-foreground))]">{Math.round(days.reduce((total, date) => total + summary(date).percent, 0) / days.length)}% average</span></div><div className="grid grid-cols-5 gap-2 sm:grid-cols-7 md:grid-cols-10">{days.map((date, index) => { const item = summary(date); const selectedDay = date === selected; return <button key={date} onClick={() => setSelected(date)} data-testid={`button-calendar-day-${index + 1}`} className={`focus-ring relative min-h-[86px] rounded-xl border p-2 text-left transition-all hover:-translate-y-0.5 ${selectedDay ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary))]/[.08] ring-2 ring-[hsl(var(--primary))]/15' : 'border-[hsl(var(--border))] bg-[hsl(var(--background))]'}`}><span className="block text-[10px] font-extrabold uppercase text-[hsl(var(--muted-foreground))]">Day</span><strong className="block text-lg tracking-[-.05em]">{index + 1}</strong><span className="mt-1 block font-mono text-[9px] font-bold text-[hsl(var(--muted-foreground))]">{item.done}/{item.total}</span><span className="absolute bottom-2 left-2 right-2 h-1 rounded-full bg-[hsl(var(--border))]"><span className={`block h-full rounded-full ${item.percent === 100 ? 'bg-[hsl(var(--primary))]' : item.percent > 0 ? 'bg-[hsl(var(--accent))]' : 'bg-transparent'}`} style={{ width: `${item.percent}%` }} /></span>{item.missed > 0 && <span className="absolute right-2 top-2 text-[9px] font-extrabold text-[hsl(var(--destructive))]">{item.missed} missed</span>}</button>; })}</div></section><section className="mt-7"><div className="mb-4 flex items-end justify-between"><div><p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--primary))]">{selected === today ? 'Today' : formatDate(selected, { weekday: 'long', month: 'short', day: 'numeric' })}</p><h2 className="m-0 mt-1 text-2xl font-extrabold tracking-[-.05em]">Day {dayNumber(state.surgeryDate, selected)} history</h2></div><span className="font-mono text-xs text-[hsl(var(--muted-foreground))]">{current.done}/{current.total} taken · {current.actual} administration times</span></div><div className="grid gap-2 md:grid-cols-2">{selectedDoses.map((dose) => <div key={dose.id} className="flex items-center gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 py-3" data-testid={`row-history-${dose.id}`}><span className="size-2.5 rounded-full" style={{ backgroundColor: dose.medication.color }} /><span className="min-w-0 flex-1"><strong className="block text-sm">{dose.medication.name}</strong><span className="text-xs text-[hsl(var(--muted-foreground))]">{dose.doseText} · scheduled {formatTime(dose.time)}</span></span>{state.records[dose.id] ? <span className="flex items-center gap-1 text-[11px] font-bold text-[hsl(var(--primary))]"><Check size={17} />{formatTime(new Date(state.records[dose.id].takenAt).toTimeString().slice(0, 5))}</span> : <span className="text-[11px] font-bold text-[hsl(var(--destructive))]">{selected < today ? 'Missed' : 'Upcoming'}</span>}</div>)}</div></section></div></Shell>;
}

function PlanPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state } = tracker;
  const current = dayNumber(state.surgeryDate);
  return <Shell><div className="mx-auto max-w-[1120px] px-5 py-8 md:px-8 md:py-12"><PageIntro eyebrow="Your care plan" title="See each treatment transition." /><div className="mb-7 rounded-2xl border border-[hsl(var(--primary))]/25 bg-[hsl(var(--primary))]/[.07] p-5"><div className="flex gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--primary))] text-white"><Eye size={18} /></div><div><p className="m-0 text-[10px] font-extrabold uppercase tracking-[.15em] text-[hsl(var(--primary))]">You are here</p><h2 className="m-0 mt-1 text-xl font-extrabold tracking-[-.04em]">Recovery day {Math.min(current, 30)}</h2><p className="m-0 mt-1 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">Morning medicines come first, eye drops run through the day, and evening medicines close the plan.</p></div></div></div><div className="space-y-4">{state.medications.map((medication) => { const active = medication.duration === null || current <= medication.duration; const phase = medication.taper.find((stage) => current >= stage.from && current <= stage.to); const nextStage = medication.taper.find((stage) => stage.from > current); return <section key={medication.id} className="overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-[var(--shadow-sm)]" data-testid={`card-plan-${medication.id}`}><div className="flex items-center gap-4 p-5"><span className="grid size-11 shrink-0 place-items-center rounded-xl text-sm font-extrabold" style={{ backgroundColor: `${medication.color}1c`, color: medication.color }}>{medication.kind === 'oral' ? <Utensils size={18} /> : <Eye size={18} />}</span><div className="min-w-0 flex-1"><h2 className="m-0 text-base font-extrabold tracking-[-.03em]">{medication.name}</h2><p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">{medication.label} · {medication.kind === 'oral' ? `${medication.morning ? 'morning' : ''}${medication.morning && medication.evening ? ' and ' : ''}${medication.evening ? 'night' : ''}` : 'eye drops throughout waking hours'}</p></div><span className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ${!active || !phase ? 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]' : 'bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]'}`}>{!active || !phase ? 'Completed' : `${phase.times} doses / day`}</span></div><div className="border-t border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 px-5 py-4"><div className="relative pl-6"><span className="absolute left-0 top-1.5 size-2.5 rounded-full" style={{ backgroundColor: medication.color }} /><p className="m-0 text-xs font-bold">{!active || !phase ? `Completed after day ${medication.duration || phase?.to || 'duration set by you'}` : `Days ${phase.from}–${phase.to} · ${phase.times} scheduled dose${phase.times === 1 ? '' : 's'} each day`}</p>{medication.kind === 'oral' && <p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">{medication.morning ? `Morning: ${medication.id === 'unnamed-tablets' ? current <= 7 ? '3 tablets' : '2 tablets' : medication.doseMorning}` : 'No morning dose'}{medication.evening ? ` · Night: ${medication.id === 'unnamed-tablets' ? current <= 7 ? '3 tablets' : '2 tablets' : medication.doseEvening}` : ''}</p>}{nextStage && <p className="m-0 mt-1 text-xs text-[hsl(var(--muted-foreground))]">Changes to {nextStage.times} doses per day on day {nextStage.from}, in {Math.max(0, nextStage.from - current)} days.</p>}{!medication.instructions && <p className="m-0 mt-2 text-xs italic text-[hsl(var(--muted-foreground))]">{DEFAULT_INSTRUCTION}</p>}</div></div></section>; })}</div></div></Shell>;
}

function SettingsCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 shadow-[var(--shadow-sm)] md:p-6"><h2 className="m-0 text-lg font-extrabold tracking-[-.04em]">{title}</h2><p className="m-0 mb-5 mt-1 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">{description}</p>{children}</section>;
}

function MedicationEditor({ medication, onSave, onCancel }: { medication: Medication; onSave: (medication: Medication) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<Medication>(() => ({ ...medication, taper: medication.taper.map((stage) => ({ ...stage })) }));
  const set = (patch: Partial<Medication>) => setDraft((current) => ({ ...current, ...patch }));
  const updateStage = (index: number, key: keyof TaperStage, value: number) => setDraft((current) => ({ ...current, taper: current.taper.map((stage, i) => i === index ? { ...stage, [key]: value } : stage) }));
  return <div className="mt-4 rounded-xl bg-[hsl(var(--background))] p-4"><div className="grid gap-3 sm:grid-cols-2"><label className="field-label">MEDICATION NAME<input value={draft.name} onChange={(event) => set({ name: event.target.value })} data-testid={`input-edit-medication-${medication.id}`} className="field-input" /></label><label className="field-label">DESCRIPTION<input value={draft.label} onChange={(event) => set({ label: event.target.value })} className="field-input" /></label></div><label className="field-label mt-3 block">INSTRUCTIONS<input value={draft.instructions} onChange={(event) => set({ instructions: event.target.value })} placeholder={DEFAULT_INSTRUCTION} className="field-input" /></label><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="field-label">DURATION IN DAYS<input type="number" min="1" value={draft.duration ?? ''} onChange={(event) => set({ duration: event.target.value ? Number(event.target.value) : null })} placeholder="Editable / not specified" className="field-input" /></label><label className="field-label">TYPE<select value={draft.kind} onChange={(event) => set({ kind: event.target.value as 'eye' | 'oral' })} className="field-input"><option value="oral">Oral medicine</option><option value="eye">Eye drop</option></select></label></div>{draft.kind === 'oral' && <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="field-label">MORNING DOSE<input value={draft.doseMorning} onChange={(event) => set({ doseMorning: event.target.value })} className="field-input" /></label><label className="field-label">NIGHT DOSE<input value={draft.doseEvening} onChange={(event) => set({ doseEvening: event.target.value })} className="field-input" /></label><label className="flex items-center gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-3 text-xs font-bold"><input type="checkbox" checked={draft.morning} onChange={(event) => set({ morning: event.target.checked })} className="size-4 accent-[hsl(var(--primary))]" />Track in morning block</label><label className="flex items-center gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-3 text-xs font-bold"><input type="checkbox" checked={draft.evening} onChange={(event) => set({ evening: event.target.checked })} className="size-4 accent-[hsl(var(--primary))]" />Track in night block</label></div>}<div className="mt-4"><div className="mb-2 flex items-center justify-between"><span className="field-label">TAPER STAGES</span><button onClick={() => setDraft((current) => ({ ...current, taper: [...current.taper, { from: (current.taper.at(-1)?.to || 0) + 1, to: (current.taper.at(-1)?.to || 0) + 1, times: 1 }] }))} className="flex items-center gap-1 text-[10px] font-extrabold text-[hsl(var(--primary))]" data-testid={`button-add-stage-${medication.id}`}><Plus size={13} /> Add stage</button></div><div className="space-y-2">{draft.taper.map((stage, index) => <div key={`${medication.id}-stage-${index}`} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">{(['from', 'to', 'times'] as const).map((key) => <label key={key} className="field-label">{key === 'times' ? 'DOSES / DAY' : key === 'from' ? 'FROM DAY' : 'TO DAY'}<input type="number" min="1" value={stage[key]} onChange={(event) => updateStage(index, key, Number(event.target.value))} className="field-input px-2" /></label>)}<button disabled={draft.taper.length === 1} onClick={() => setDraft((current) => ({ ...current, taper: current.taper.filter((_, i) => i !== index) }))} className="grid size-10 place-items-center rounded-lg border border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]" aria-label="Remove taper stage"><Trash2 size={13} /></button></div>)}</div></div><div className="mt-4 flex gap-2"><button onClick={() => onSave({ ...draft, name: draft.name.trim() || medication.name, taper: draft.taper.map((stage) => ({ from: Math.max(1, stage.from), to: Math.max(stage.from, stage.to), times: Math.max(1, stage.times) })).sort((a, b) => a.from - b.from) })} data-testid={`button-save-medication-${medication.id}`} className="min-h-11 flex-1 rounded-lg bg-[hsl(var(--primary))] px-3 text-xs font-extrabold text-white">Save medication</button><button onClick={onCancel} data-testid={`button-cancel-medication-${medication.id}`} className="grid size-11 place-items-center rounded-lg border border-[hsl(var(--border))]" aria-label="Cancel editing"><X size={15} /></button></div></div>;
}

function SettingsPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state, update, reset } = tracker;
  const [, setLocation] = useLocation();
  const [wake, setWake] = useState(state.wakeTime);
  const [bed, setBed] = useState(state.bedTime);
  const [delay, setDelay] = useState(state.morningDelay);
  const [gapEnabled, setGapEnabled] = useState(state.confirmGap);
  const [saved, setSaved] = useState(false);
  const [permission, setPermission] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  const [editingId, setEditingId] = useState<string | null>(null);
  const saveSchedule = () => { update({ wakeTime: wake, bedTime: bed, morningDelay: Math.max(0, delay), confirmGap: gapEnabled, gapMinutes: 15 }); setSaved(true); window.setTimeout(() => setSaved(false), 2500); };
  const requestNotifications = async () => { if ('Notification' in window) setPermission(await Notification.requestPermission()); };
  return <Shell><div className="mx-auto max-w-[900px] px-5 py-8 md:px-8 md:py-12"><PageIntro eyebrow="Preferences" title="Make the plan fit your day." /><div className="space-y-5"><SettingsCard title="Recovery details" description="The anchor for your treatment day and all saved dose history."><label className="field-label block">SURGERY DATE<input type="date" value={state.surgeryDate} onChange={(event) => update({ surgeryDate: event.target.value })} data-testid="input-surgery-date" className="field-input max-w-xs" /></label><p className="mt-3 flex gap-2 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]"><Info size={14} className="shrink-0" />Changing this date recalculates unrecorded doses. Recorded doses are never removed.</p></SettingsCard><SettingsCard title="Waking hours and spacing" description="Unrecorded doses recalculate from this window. The eye-drop gap is reminder guidance, not a lockout."><div className="grid gap-4 sm:grid-cols-2"><label className="field-label">WAKE UP<input type="time" value={wake} onChange={(event) => setWake(event.target.value)} data-testid="input-wake-time" className="field-input" /></label><label className="field-label">BEDTIME<input type="time" value={bed} onChange={(event) => setBed(event.target.value)} data-testid="input-bed-time" className="field-input" /></label></div><div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr]"><label className="field-label">MORNING CONVENIENCE DELAY (MINUTES)<input type="number" min="0" max="120" value={delay} onChange={(event) => setDelay(Number(event.target.value))} data-testid="input-morning-delay" className="field-input" /><small className="mt-1 block text-[11px] font-medium normal-case tracking-normal text-[hsl(var(--muted-foreground))]">Optional scheduling convenience after morning medicines. Default: 15 minutes.</small></label><label className="flex items-start gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-4 text-xs font-bold"><input type="checkbox" checked={gapEnabled} onChange={(event) => setGapEnabled(event.target.checked)} data-testid="input-confirm-gap" className="mt-0.5 size-4 accent-[hsl(var(--primary))]" /><span><strong className="block text-sm">Confirm eye-drop gap guidance</strong><small className="mt-1 block font-medium leading-relaxed text-[hsl(var(--muted-foreground))]">Different eye drops are distributed at least 15 minutes apart where possible.</small></span></label></div><div className="mt-4 flex flex-wrap items-center gap-3"><button onClick={saveSchedule} data-testid="button-save-times" className="min-h-12 rounded-xl bg-[hsl(var(--primary))] px-5 text-xs font-extrabold text-white">{saved ? 'Saved' : 'Save schedule settings'}</button><span className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))]"><LockKeyhole size={13} />Gap guidance: {state.gapMinutes} minutes</span></div></SettingsCard><SettingsCard title="Medication list" description="Edit every name, instruction, duration, frequency, and taper stage. If an instruction is blank, the tracker displays the exact safety fallback."><div className="divide-y divide-[hsl(var(--border))]">{state.medications.map((medication) => <div key={medication.id} className="py-4 first:pt-0 last:pb-0"><div className="flex items-center gap-3"><span className="size-3 rounded-full" style={{ backgroundColor: medication.color }} /><span className="flex-1 text-sm font-extrabold">{medication.name}<small className="ml-2 font-medium text-[hsl(var(--muted-foreground))]">{medication.kind === 'oral' ? 'oral' : 'eye drop'}</small></span><button onClick={() => setEditingId(editingId === medication.id ? null : medication.id)} data-testid={`button-edit-medication-${medication.id}`} className="focus-ring grid size-11 place-items-center rounded-xl text-[hsl(var(--primary))] hover:bg-[hsl(var(--secondary))]"><Pencil size={16} /></button><button onClick={() => update({ medications: state.medications.filter((item) => item.id !== medication.id) })} data-testid={`button-remove-medication-${medication.id}`} className="focus-ring grid size-11 place-items-center rounded-xl text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--destructive))]/10 hover:text-[hsl(var(--destructive))]" aria-label={`Remove ${medication.name}`}><Trash2 size={16} /></button></div>{editingId === medication.id && <MedicationEditor medication={medication} onSave={(next) => { update({ medications: state.medications.map((item) => item.id === next.id ? next : item) }); setEditingId(null); }} onCancel={() => setEditingId(null)} />}</div>)}</div><button onClick={() => { const missing = seedMeds.find((seed) => !state.medications.some((medication) => medication.id === seed.id)); if (missing) update({ medications: [...state.medications, missing] }); }} disabled={state.medications.length >= seedMeds.length} data-testid="button-add-medication" className="mt-5 flex min-h-11 items-center gap-2 rounded-xl border border-[hsl(var(--border))] px-4 text-xs font-extrabold text-[hsl(var(--primary))] disabled:opacity-40"><Plus size={15} />Add a removed medication</button><p className="mt-4 flex gap-2 rounded-xl bg-[hsl(var(--accent))]/15 p-3 text-xs leading-relaxed text-[hsl(var(--accent-foreground))]"><Info size={14} className="mt-0.5 shrink-0" />Medication names, instructions, and stages should match your ophthalmologist’s prescription.</p></SettingsCard><SettingsCard title="Reminders" description="A quiet nudge, only if your browser allows it."><div className="flex items-center gap-4"><div className="grid size-11 place-items-center rounded-xl bg-[hsl(var(--secondary))] text-[hsl(var(--primary))]"><Bell size={20} /></div><div className="flex-1"><strong className="block text-sm">Browser notifications</strong><span className="text-xs text-[hsl(var(--muted-foreground))]">{permission === 'granted' ? 'Reminders are allowed on this device.' : permission === 'denied' ? 'Notifications are blocked in browser settings.' : permission === 'unsupported' ? 'This browser does not support reminders.' : 'Not enabled yet.'}</span></div><button onClick={requestNotifications} disabled={permission === 'granted' || permission === 'denied' || permission === 'unsupported'} data-testid="button-enable-notifications" className="min-h-11 rounded-xl border border-[hsl(var(--border))] px-4 text-xs font-extrabold text-[hsl(var(--primary))] disabled:opacity-50">{permission === 'granted' ? 'Enabled' : 'Allow reminders'}</button></div></SettingsCard><SettingsCard title="Setup controls" description="Start fresh only if your care plan has changed. Saved history is removed only after confirmation."><button onClick={() => { if (window.confirm('Reset this tracker and return to setup?')) { reset(); setLocation('/setup'); } }} data-testid="button-reset-tracker" className="flex min-h-11 items-center gap-2 rounded-xl border border-[hsl(var(--destructive))]/30 px-4 text-xs font-extrabold text-[hsl(var(--destructive))]"><RotateCcw size={15} />Reset and start over</button></SettingsCard></div></div></Shell>;
}

function SetupPage({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { state, update } = tracker;
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(state.surgeryDate);
  const [wake, setWake] = useState(state.wakeTime);
  const [bed, setBed] = useState(state.bedTime);
  const [gap, setGap] = useState(true);
  useEffect(() => { if (state.setupComplete) setLocation('/'); }, [state.setupComplete, setLocation]);
  const finish = () => { update({ setupComplete: true, surgeryDate: date, wakeTime: wake, bedTime: bed, gapMinutes: 15, morningDelay: 15, confirmGap: gap }); setLocation('/'); };
  return <Shell setup><div className="mx-auto flex min-h-[100dvh] max-w-[1060px] flex-col px-5 py-8 md:px-10 md:py-12"><Brand /><div className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-24"><div className="fade-up"><div className="mb-6 grid size-16 place-items-center rounded-[22px] bg-[hsl(var(--accent))] text-[hsl(var(--accent-foreground))] shadow-[var(--shadow-md)]"><Eye size={31} /></div><p className="mb-3 text-[11px] font-extrabold uppercase tracking-[.2em] text-[hsl(var(--primary))]">Welcome to clearview</p><h1 className="m-0 max-w-md text-[clamp(2.7rem,7vw,5rem)] font-extrabold leading-[.95] tracking-[-.08em]">A little less to remember.</h1><p className="mt-6 max-w-sm text-base leading-relaxed text-[hsl(var(--muted-foreground))]">Set up one calm, clear rhythm for the days after your LASIK surgery, including your tablets, syrup, and eye drops.</p><div className="mt-8 flex gap-2"><span className={`h-1.5 w-12 rounded-full ${step === 1 ? 'bg-[hsl(var(--primary))]' : 'bg-[hsl(var(--secondary))]'}`} /><span className={`h-1.5 w-12 rounded-full ${step === 2 ? 'bg-[hsl(var(--primary))]' : 'bg-[hsl(var(--secondary))]'}`} /></div></div><div className="fade-up-2 rounded-[1.5rem] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 shadow-[var(--shadow-md)] md:p-8">{step === 1 ? <><p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">Step 1 of 2</p><h2 className="m-0 mt-2 text-2xl font-extrabold tracking-[-.05em]">Set your daily window</h2><p className="mt-2 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">Morning medicines come first, then eye drops are distributed through the day, with evening medicines last.</p><div className="mt-7 space-y-4"><Field label="SURGERY DATE" type="date" value={date} onChange={setDate} testId="input-setup-date" /><div className="grid gap-4 sm:grid-cols-2"><Field label="WAKE UP" type="time" value={wake} onChange={setWake} testId="input-setup-wake" /><Field label="BEDTIME" type="time" value={bed} onChange={setBed} testId="input-setup-bed" /></div><label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-4"><input type="checkbox" checked={gap} onChange={(event) => setGap(event.target.checked)} data-testid="input-confirm-gap" className="mt-0.5 size-4 accent-[hsl(var(--primary))]" /><span><strong className="block text-sm">Confirm 15-minute eye-drop gap guidance</strong><small className="mt-1 block text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">This spaces different eye drops where possible. TAKEN NOW always remains available.</small></span></label></div><button onClick={() => setStep(2)} disabled={!date || !wake || !bed || !gap} data-testid="button-continue-setup" className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[hsl(var(--primary))] text-sm font-extrabold text-white disabled:opacity-50">Review your plan <ChevronRight size={17} /></button></> : <><button onClick={() => setStep(1)} data-testid="button-back-setup" className="mb-5 flex items-center gap-1 text-xs font-extrabold text-[hsl(var(--primary))]">Back</button><p className="m-0 text-[10px] font-extrabold uppercase tracking-[.16em] text-[hsl(var(--muted-foreground))]">Step 2 of 2</p><h2 className="m-0 mt-2 text-2xl font-extrabold tracking-[-.05em]">Confirm your full plan</h2><p className="mt-2 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">Your original six eye drops stay alongside the prescribed oral routine.</p><div className="mt-6 divide-y divide-[hsl(var(--border))] rounded-xl border border-[hsl(var(--border))] px-4">{seedMeds.map((medication) => <div key={medication.id} className="flex items-center gap-3 py-3"><span className="size-2.5 rounded-full" style={{ backgroundColor: medication.color }} /><span className="flex-1 text-sm font-extrabold">{medication.name}</span><span className="text-[10px] font-bold text-[hsl(var(--muted-foreground))]">{medication.kind === 'oral' ? 'oral routine' : `${medication.taper[0].times}x eye drop`} </span></div>)}</div><div className="mt-5 flex gap-3 rounded-xl bg-[hsl(var(--secondary))]/70 p-4 text-xs leading-relaxed text-[hsl(var(--secondary-foreground))]"><ShieldCheck size={16} className="shrink-0" /><span><strong>Spacing guidance is on.</strong> Morning medicines start at {formatTime(wake)}, eye drops fit between {formatTime(wake)} and {formatTime(bed)}, and night medicines close the plan.</span></div><button onClick={finish} data-testid="button-finish-setup" className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[hsl(var(--primary))] text-sm font-extrabold text-white"><Check size={17} />Start my recovery plan</button></>}</div></div><p className="text-center text-[11px] leading-relaxed text-[hsl(var(--muted-foreground))]">Your information stays on this device.</p></div></Shell>;
}

function Field({ label, type, value, onChange, testId }: { label: string; type: string; value: string; onChange: (value: string) => void; testId: string }) {
  return <label className="field-label">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} data-testid={testId} className="field-input" /></label>;
}

function Router() {
  const tracker = useTracker();
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}><Switch><Route path="/setup"><SetupPage tracker={tracker} /></Route><Route path="/calendar"><CalendarPage tracker={tracker} /></Route><Route path="/plan"><PlanPage tracker={tracker} /></Route><Route path="/settings"><SettingsPage tracker={tracker} /></Route><Route path="/">{tracker.state.setupComplete ? <TodayPage tracker={tracker} /> : <SetupPage tracker={tracker} />}</Route><Route component={NotFound} /></Switch></ErrorBoundary>;
}

function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

export default App;