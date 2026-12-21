// Host Desk Today screen (UI Kit, jira:globalPage).
// Two tabs: Today (the day across all properties) and Setup.
// Data comes from the resolver in src/resolvers/ui.ts via invoke().

import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  DatePicker,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Link,
  LoadingButton,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  ProgressBar,
  ProgressTracker,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  StackBarChart,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  Textfield,
  Toggle,
  User,
  UserPicker,
} from '@forge/react';
import { invoke, rovo } from '@forge/bridge';
import { STATE_WORD, TILE_LOZENGE, UnitBoard } from './unitBoard';

type Res<T> = { ok: true; data: T } | { ok: false; error: string };
type MsgState = {
  kind: 'success' | 'error' | 'information';
  text: string;
  link?: { href: string; label: string };
};

function StatusMessage({ msg }: { msg: MsgState }) {
  return (
    <SectionMessage appearance={msg.kind}>
      {msg.link ? (
        <Inline space="space.100" alignBlock="center">
          <Text>{msg.text}</Text>
          <Link href={msg.link.href}>{msg.link.label}</Link>
        </Inline>
      ) : (
        <Text>{msg.text}</Text>
      )}
    </SectionMessage>
  );
}

async function call<T>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
  const res = (await invoke(name, payload)) as Res<T>;
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

type StepStatus = 'unvisited' | 'current' | 'visited';

interface QSStep {
  id: string;
  label: string;
  status: StepStatus;
  ok?: boolean;
  detail?: string;
}

const QS_BASE: QSStep[] = [
  { id: 'project', label: 'Project', status: 'unvisited' },
  { id: 'space', label: 'Space', status: 'unvisited' },
  { id: 'teams', label: 'Teams', status: 'unvisited' },
  { id: 'sample', label: 'Sample rentals', status: 'unvisited' },
  { id: 'checks', label: 'Check connections', status: 'unvisited' },
];

function useQuickStart(opts: { projectKey?: string; spaceKey?: string; onComplete?: () => Promise<void> | void }) {
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [steps, setSteps] = useState<QSStep[]>(QS_BASE);
  const [checks, setChecks] = useState<any[]>();

  const setStep = (idx: number, patch: Partial<QSStep>) =>
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));

  const start = async () => {
    setRunning(true);
    setStarted(true);
    setChecks(undefined);
    setSteps(QS_BASE.map((s) => ({ ...s })));

    const runners: (() => Promise<string>)[] = [
      async () => {
        const r: any = await call('qsProject', opts.projectKey ? { projectKey: opts.projectKey } : {});
        return r.detail;
      },
      async () => {
        const r: any = await call('qsSpace', opts.spaceKey ? { spaceKey: opts.spaceKey } : {});
        return r.detail;
      },
      async () => {
        const r: any = await call('qsTeams');
        return r.detail;
      },
      async () => {
        const r: any = await call('loadSample');
        const past = Number(r.pastIssuesCreated ?? 0);
        const open = r.issuesCreated.length - past;
        const base = `Loaded ${r.properties} properties, ${r.bookings} bookings, ${open} open guest issue(s)${past ? ` and ${past} closed one(s) for repair history` : ''}.`;
        // Show loader warnings (for example no Jira project) instead of a silent OK.
        if (r.warnings?.length) throw new Error(`${base} ${r.warnings.join(' ')}`);
        return base;
      },
      async () => {
        const r: any[] = await call('checkConnections');
        setChecks(r);
        const okCount = r.filter((c) => c.ok).length;
        return `${okCount} of ${r.length} checks OK.`;
      },
    ];

    for (let i = 0; i < runners.length; i++) {
      setStep(i, { status: 'current', detail: undefined, ok: undefined });
      try {
        const detail = await runners[i]();
        setStep(i, { status: 'visited', ok: true, detail });
      } catch (e) {
        const suffix = i === 0 ? ' Pick an existing Jira project in Setup if needed.' : '';
        setStep(i, { status: 'visited', ok: false, detail: `${String(e).slice(0, 180)}${suffix}` });
      }
    }

    setRunning(false);
    await opts.onComplete?.();
  };

  return { running, started, steps, checks, start };
}

function QuickStartResults({ steps, checks }: { steps: QSStep[]; checks?: any[] }) {
  return (
    <Stack space="space.200">
      <ProgressTracker
        items={steps.map((s) => ({
          id: s.id,
          label: s.label,
          status: s.status,
          percentageComplete: s.status === 'visited' ? 100 : 0,
        }))}
      />
      <Stack space="space.050">
        {steps
          .filter((s) => s.detail)
          .map((s) => (
            <Inline key={s.id} space="space.100" alignBlock="center">
              <Lozenge appearance={s.ok ? 'success' : 'removed'}>{s.ok ? 'OK' : 'Failed'}</Lozenge>
              <Text size="small">{`${s.label}: ${s.detail}`}</Text>
            </Inline>
          ))}
      </Stack>
      {checks && <ChecksTable checks={checks} />}
    </Stack>
  );
}

function ChecksTable({ checks }: { checks: any[] }) {
  return (
    <DynamicTable
      head={{
        cells: [
          { key: 'check', content: 'Check' },
          { key: 'result', content: 'Result' },
          { key: 'detail', content: 'Detail' },
        ],
      }}
      rows={checks.map((c: any) => ({
        key: c.check,
        cells: [
          { key: 'check', content: c.check },
          { key: 'result', content: <Lozenge appearance={c.ok ? 'success' : 'removed'}>{c.ok ? 'OK' : 'Failed'}</Lozenge> },
          { key: 'detail', content: c.detail },
        ],
      }))}
    />
  );
}

// ---------- Today tab ----------

function Stat({
  label,
  value,
  badge,
  progress,
}: {
  label: string;
  value: number | string;
  badge?: number;
  progress?: number;
}) {
  return (
    <Box padding="space.150" backgroundColor="color.background.neutral" xcss={{ borderRadius: 'border.radius' }}>
      <Stack space="space.050">
        <Inline space="space.100" alignBlock="center">
          <Heading size="large">{String(value)}</Heading>
          {badge !== undefined && badge > 0 && <Badge appearance="important">{badge}</Badge>}
        </Inline>
        <Text size="small">{label}</Text>
        {progress !== undefined && <ProgressBar value={Math.max(0, Math.min(1, progress))} ariaLabel={label} />}
      </Stack>
    </Box>
  );
}

function ageLabel(iso?: string): string {
  if (!iso) return '';
  const diffMs = Date.now() - Date.parse(iso);
  if (!Number.isFinite(diffMs) || diffMs < 0) return '';
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 24) return `${Math.max(1, hours)}h`;
  return `${Math.floor(hours / 24)}d`;
}

function parseIssueSummary(summary: string): { unit: string; problem: string } {
  const m = summary.match(/^\[([^·\]]+)(?:·[^\]]+)?\]\s*(.*)$/);
  if (m) return { unit: m[1].trim(), problem: m[2].trim() };
  return { unit: '', problem: summary };
}

function UnitModal({ tile, onClose, rovoOk, date }: { tile: any; onClose: () => void; rovoOk: boolean; date: string }) {
  return (
    <Modal onClose={onClose}>
      <ModalHeader>
        <ModalTitle>{`${tile.unit}, ${tile.property}`}</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <Stack space="space.150">
          <Inline space="space.100" alignBlock="center">
            <Lozenge appearance={TILE_LOZENGE[tile.state]}>{STATE_WORD[tile.state]}</Lozenge>
            <Text>{tile.detail}</Text>
          </Inline>
          <Text>{tile.guestNow ? `Tonight: ${tile.guestNow}` : 'Tonight: no guest staying over'}</Text>
          {tile.departure && <Text>{`Checking out today: ${tile.departure.guest}`}</Text>}
          {tile.arrival && (
            <Text>
              {`Arriving today: ${tile.arrival.guest}, ${tile.arrival.guests} guest(s) via ${tile.arrival.channel}, until ${tile.arrival.checkOut}`}
            </Text>
          )}
          {tile.cleaning && (
            <Inline space="space.100" alignBlock="center">
              <Text>Cleaning</Text>
              <Link href={`/browse/${tile.cleaning.issueKey}`}>{tile.cleaning.issueKey}</Link>
              <Lozenge>{tile.cleaning.status}</Lozenge>
              {tile.cleaning.assigneeId && <User accountId={tile.cleaning.assigneeId} />}
            </Inline>
          )}
          {tile.issues?.length > 0 && (
            <Stack space="space.050">
              <Text weight="medium">Open guest issues</Text>
              {tile.issues.map((i: any) => (
                <Inline key={i.key} space="space.100" alignBlock="center">
                  <Link href={`/browse/${i.key}`}>{i.key}</Link>
                  <Text>{parseIssueSummary(i.summary).problem}</Text>
                  {i.escalated ? (
                    <Lozenge appearance="removed" isBold>
                      Escalated
                    </Lozenge>
                  ) : i.urgent ? (
                    <Lozenge appearance="removed">Urgent</Lozenge>
                  ) : null}
                </Inline>
              ))}
            </Stack>
          )}
          {tile.manualUrl && <Link href={tile.manualUrl}>House manual</Link>}
        </Stack>
      </ModalBody>
      <ModalFooter>
        {rovoOk && (
          <Button
            appearance="subtle"
            onClick={() =>
              rovo.open({
                type: 'forge',
                agentName: 'Host Desk',
                agentKey: 'host-desk-agent',
                prompt: `What is going on with ${tile.unit} at ${tile.property} on ${date}?`,
              })
            }
          >
            Ask Host Desk
          </Button>
        )}
        <Button appearance="primary" onClick={onClose}>
          Close
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function TodayTab() {
  const [dateInput, setDateInput] = useState<string>('today');
  const [propertyFilter, setPropertyFilter] = useState<string>('');
  const [day, setDay] = useState<any>(null);
  const [week, setWeek] = useState<any[]>([]);
  const [rovoOk, setRovoOk] = useState(false);
  const [error, setError] = useState<string>();
  const [planning, setPlanning] = useState(false);
  const [planMsg, setPlanMsg] = useState<string>();
  const [routineBusy, setRoutineBusy] = useState(false);
  const [routineMsg, setRoutineMsg] = useState<MsgState>();
  const [moveTarget, setMoveTarget] = useState<{ unit: string; toUnit: string; guest: string; date: string }>();
  const [moving, setMoving] = useState(false);
  const [moveMsg, setMoveMsg] = useState<string>();
  const [openTile, setOpenTile] = useState<any>();

  const load = async (d = dateInput, p = propertyFilter) => {
    setDay(null);
    setError(undefined);
    try {
      const payload = { date: d, property: p || undefined };
      const [dayData, weekData] = await Promise.all([
        call<any>('getDay', payload),
        call<any[]>('getWeek', payload).catch(() => []),
      ]);
      setDay(dayData);
      setWeek(weekData);
    } catch (e) {
      setError(String(e));
    }
  };
  useEffect(() => {
    load();
  }, [dateInput, propertyFilter]);

  useEffect(() => {
    rovo
      .isEnabled()
      .then(setRovoOk)
      .catch(() => setRovoOk(false));
  }, []);

  const qs = useQuickStart({ onComplete: () => load() });

  const plan = async () => {
    setPlanning(true);
    setPlanMsg(undefined);
    try {
      const r: any = await call('planTurnovers', { date: day?.date ?? dateInput });
      setPlanMsg(r.message);
      await load();
    } catch (e) {
      setPlanMsg(String(e));
    } finally {
      setPlanning(false);
    }
  };

  const runRoutineNow = async () => {
    setRoutineBusy(true);
    setRoutineMsg(undefined);
    try {
      const r: any = await call('runMorningRoutine');
      setRoutineMsg({
        kind: r.ok ? 'success' : 'error',
        text: r.message,
        link: r.briefUrl ? { href: r.briefUrl, label: 'Daily brief' } : undefined,
      });
      await load();
    } catch (e) {
      setRoutineMsg({ kind: 'error', text: `${String(e)}. Check Host Desk > Setup and try again.` });
    } finally {
      setRoutineBusy(false);
    }
  };

  const confirmMove = async () => {
    if (!moveTarget) return;
    setMoving(true);
    setMoveMsg(undefined);
    try {
      const r: any = await call('moveGuest', {
        unit: moveTarget.unit,
        date: moveTarget.date,
        toUnit: moveTarget.toUnit,
        reason: 'Rescue move from Today screen',
      });
      setMoveMsg(r.message);
      setMoveTarget(undefined);
      await load();
    } catch (e) {
      setMoveMsg(String(e));
    } finally {
      setMoving(false);
    }
  };

  const bookingHead = {
    cells: [
      { key: 'unit', content: 'Unit' },
      { key: 'property', content: 'Property' },
      { key: 'guest', content: 'Guest' },
      { key: 'stay', content: 'Stay' },
      { key: 'flag', content: '' },
    ],
  };
  const bookingRows = (rows: any[]) =>
    rows.map((r) => ({
      key: r.bookingId,
      cells: [
        { key: 'unit', content: r.unit },
        { key: 'property', content: r.property },
        { key: 'guest', content: `${r.guest} · ${r.guests} · ${r.channel}` },
        { key: 'stay', content: `${r.checkIn} → ${r.checkOut}` },
        { key: 'flag', content: r.sameDayTurn ? <Lozenge appearance="moved">Same-day turn</Lozenge> : '' },
      ],
    }));

  if (day?.needsSetup) {
    return (
      <Stack space="space.200">
        <EmptyState
          header="Set up Host Desk in one click"
          description="Creates a Host Desk project and space, picks your teams, and loads sample rentals."
          primaryAction={
            <LoadingButton appearance="primary" isLoading={qs.running} onClick={qs.start}>
              Quick start
            </LoadingButton>
          }
        />
        {qs.started && <QuickStartResults steps={qs.steps} checks={qs.checks} />}
      </Stack>
    );
  }

  const propOptions = [
    { label: 'All properties', value: '' },
    ...((day?.properties ?? []).map((p: any) => ({ label: p.name, value: p.id })) as any[]),
  ];

  const chartData = week.flatMap((w: any) => [
    { day: w.label, count: w.checkOuts, kind: 'Check-outs' },
    { day: w.label, count: w.checkIns, kind: 'Check-ins' },
  ]);

  const cleaningGroups: { key: string; assigneeId?: string; items: any[] }[] = [];
  for (const c of day?.cleanings ?? []) {
    const gk = c.assigneeId ?? 'unassigned';
    let group = cleaningGroups.find((g) => g.key === gk);
    if (!group) {
      group = { key: gk, assigneeId: c.assigneeId, items: [] };
      cleaningGroups.push(group);
    }
    group.items.push(c);
  }

  const urgentCount = (day?.openIssues ?? []).filter((i: any) => i.labels?.includes('urgency-urgent')).length;

  return (
    <Stack space="space.300">
      <Inline space="space.100" alignBlock="center">
        <Button appearance={dateInput === 'yesterday' ? 'primary' : 'default'} onClick={() => setDateInput('yesterday')}>
          Yesterday
        </Button>
        <Button appearance={dateInput === 'today' ? 'primary' : 'default'} onClick={() => setDateInput('today')}>
          Today
        </Button>
        <Button appearance={dateInput === 'tomorrow' ? 'primary' : 'default'} onClick={() => setDateInput('tomorrow')}>
          Tomorrow
        </Button>
        <DatePicker
          value={day?.date ?? ''}
          onChange={(v: string) => {
            if (v) setDateInput(v);
          }}
        />
        <Select
          placeholder="All properties"
          options={propOptions}
          value={propOptions.find((o) => o.value === propertyFilter)}
          onChange={(o: any) => setPropertyFilter(o?.value ?? '')}
        />
        <Button onClick={() => load()}>Refresh</Button>
        <LoadingButton isLoading={routineBusy} onClick={runRoutineNow}>
          Run morning routine now
        </LoadingButton>
        {day?.briefUrl && <Link href={day.briefUrl}>Daily brief</Link>}
        {rovoOk && day && (
          <Button
            appearance="primary"
            onClick={() =>
              rovo.open({
                type: 'forge',
                agentName: 'Host Desk',
                agentKey: 'host-desk-agent',
                prompt: `What needs attention at ${day.propertyFilter || 'all properties'} on ${day.date}?`,
              })
            }
          >
            Ask Host Desk
          </Button>
        )}
      </Inline>

      {error && (
        <SectionMessage appearance="error" title="Could not load the day">
          <Text>{`${error}. Check Host Desk > Setup and press Refresh.`}</Text>
        </SectionMessage>
      )}
      {routineMsg && <StatusMessage msg={routineMsg} />}
      {!day && !error && <Spinner label="Loading" />}

      {day && (
        <Stack space="space.300">
          <Heading size="medium">{day.dateLabel}</Heading>
          {day.escalated?.length > 0 && (
            <SectionMessage appearance="error" title="Escalated: urgent issues with no progress">
              <Stack space="space.050">
                {day.escalated.map((i: any) => (
                  <Inline key={i.key} space="space.100" alignBlock="center">
                    <Link href={`/browse/${i.key}`}>{i.key}</Link>
                    <Text>{`${[i.summary, i.unit, i.property].filter(Boolean).join(' · ')} · open ${ageLabel(i.created)}`}</Text>
                    {i.assigneeId ? <User accountId={i.assigneeId} /> : <Text>Unassigned</Text>}
                  </Inline>
                ))}
              </Stack>
            </SectionMessage>
          )}
          {day.risks?.length ? (
            <SectionMessage appearance="warning" title="At-risk arrivals">
              <Stack space="space.100">
                {day.risks.map((r: any) => (
                  <Stack key={r.unitId} space="space.050">
                    <Inline space="space.100" alignBlock="center">
                      <Lozenge appearance={r.level === 'high' ? 'removed' : r.level === 'medium' ? 'moved' : 'default'}>
                        {r.level === 'high' ? 'High risk' : r.level === 'medium' ? 'Medium risk' : 'Low risk'}
                      </Lozenge>
                      <Text>{`${r.unit} (${r.property}) · ${r.guest} arrives ${r.checkInTime}`}</Text>
                    </Inline>
                    <Text size="small">{`${r.reasons.join('. ')}. ${r.suggestion}`}</Text>
                    {r.alternatives?.length > 0 && (
                      <Inline space="space.100">
                        {r.alternatives.map((alt: string) => (
                          <Button
                            key={alt}
                            appearance="subtle"
                            onClick={() => setMoveTarget({ unit: r.unit, toUnit: alt, guest: r.guest, date: day.date })}
                          >
                            {`Move guest to ${alt}`}
                          </Button>
                        ))}
                      </Inline>
                    )}
                  </Stack>
                ))}
              </Stack>
            </SectionMessage>
          ) : (
            <SectionMessage appearance="success">
              <Text>
                {dateInput === 'tomorrow' ? "All of tomorrow's arrivals look ready." : 'Arrivals look ready.'}
              </Text>
            </SectionMessage>
          )}
          {moveMsg && (
            <SectionMessage appearance="information">
              <Text>{moveMsg}</Text>
            </SectionMessage>
          )}
          <ModalTransition>
            {moveTarget && (
              <Modal onClose={() => setMoveTarget(undefined)}>
                <ModalHeader>
                  <ModalTitle>{`Move ${moveTarget.guest} to ${moveTarget.toUnit}`}</ModalTitle>
                </ModalHeader>
                <ModalBody>
                  <Text>
                    {`Move ${moveTarget.guest}'s arrival on ${moveTarget.date} from ${moveTarget.unit} to ${moveTarget.toUnit}? This updates the booking, creates a prep task in Jira, and comments on open issues for ${moveTarget.unit}.`}
                  </Text>
                </ModalBody>
                <ModalFooter>
                  <Button appearance="subtle" onClick={() => setMoveTarget(undefined)}>
                    Cancel
                  </Button>
                  <LoadingButton appearance="primary" isLoading={moving} onClick={confirmMove}>
                    Confirm move
                  </LoadingButton>
                </ModalFooter>
              </Modal>
            )}
          </ModalTransition>
          {day.warnings.map((w: string) => (
            <SectionMessage key={w} appearance="warning">
              <Text>{w}</Text>
            </SectionMessage>
          ))}
          <Inline space="space.200">
            <Stat
              label="Occupied tonight"
              value={`${day.totals.occupiedTonight} of ${day.totals.units}`}
              progress={day.totals.units ? day.totals.occupiedTonight / day.totals.units : 0}
            />
            <Stat label="Check-outs" value={day.totals.checkOuts} />
            <Stat label="Check-ins" value={day.totals.checkIns} />
            <Stat label="Same-day turns" value={day.totals.sameDayTurns} />
            <Stat label="Open guest issues" value={day.openIssues.length} badge={urgentCount} />
          </Inline>

          {day.board?.length > 0 && (
            <Stack space="space.100">
              <Heading size="small">Unit board</Heading>
              <UnitBoard tiles={day.board} onOpen={setOpenTile} />
            </Stack>
          )}
          <ModalTransition>
            {openTile && (
              <UnitModal tile={openTile} rovoOk={rovoOk} date={day.date} onClose={() => setOpenTile(undefined)} />
            )}
          </ModalTransition>

          {chartData.length > 0 && (
            <Stack space="space.100">
              <Heading size="small">Week ahead</Heading>
              <StackBarChart
                data={chartData}
                xAccessor="day"
                yAccessor="count"
                colorAccessor="kind"
                height={240}
              />
            </Stack>
          )}

          <Stack space="space.100">
            <Inline spread="space-between" alignBlock="center">
              <Heading size="small">Cleaning board</Heading>
              <LoadingButton appearance="primary" isLoading={planning} onClick={plan} isDisabled={!day.checkOuts.length}>
                {`Plan cleanings for ${day.dateLabel}`}
              </LoadingButton>
            </Inline>
            {planMsg && (
              <SectionMessage appearance="information">
                <Text>{planMsg}</Text>
              </SectionMessage>
            )}
            {cleaningGroups.length > 0 ? (
              <Stack space="space.150">
                {cleaningGroups.map((g) => (
                  <Box key={g.key} padding="space.150" backgroundColor="color.background.neutral">
                    <Stack space="space.100">
                      {g.assigneeId ? <User accountId={g.assigneeId} /> : <Text>Unassigned</Text>}
                      {g.items.map((c) => {
                        const st = String(c.status ?? '').toLowerCase();
                        const app = c.ready || st.includes('done')
                          ? 'success'
                          : st.includes('progress')
                            ? 'inprogress'
                            : 'default';
                        return (
                          <Inline key={c.issueKey} space="space.100" alignBlock="center">
                            <Text>{`${c.unit} (${c.property})`}</Text>
                            <Link href={`/browse/${c.issueKey}`}>{c.issueKey}</Link>
                            <Lozenge appearance={app}>{c.ready ? 'Ready' : c.status}</Lozenge>
                          </Inline>
                        );
                      })}
                    </Stack>
                  </Box>
                ))}
              </Stack>
            ) : (
              <Text size="small">No cleanings planned for this day yet.</Text>
            )}
            <DynamicTable
              head={bookingHead}
              rows={bookingRows(day.checkOuts)}
              emptyView={<Text>No check-outs.</Text>}
            />
          </Stack>

          <Stack space="space.100">
            <Heading size="small">Check-ins</Heading>
            <DynamicTable head={bookingHead} rows={bookingRows(day.checkIns)} emptyView={<Text>No check-ins.</Text>} />
          </Stack>

          <Stack space="space.100">
            <Heading size="small">Open guest issues</Heading>
            <DynamicTable
              head={{
                cells: [
                  { key: 'unit', content: 'Unit' },
                  { key: 'problem', content: 'Problem' },
                  { key: 'urgency', content: 'Urgency' },
                  { key: 'age', content: 'Age' },
                  { key: 'assignee', content: 'Assignee' },
                  { key: 'key', content: 'Key' },
                ],
              }}
              rows={day.openIssues.map((i: any) => {
                const parsed = parseIssueSummary(i.summary ?? '');
                const urg = i.labels?.includes('urgency-urgent')
                  ? 'urgent'
                  : i.labels?.includes('urgency-low')
                    ? 'low'
                    : 'normal';
                return {
                  key: i.key,
                  cells: [
                    { key: 'unit', content: i.unit || parsed.unit || '—' },
                    { key: 'problem', content: parsed.problem },
                    {
                      key: 'urgency',
                      content: (
                        <Inline space="space.050">
                          <Lozenge appearance={urg === 'urgent' ? 'removed' : urg === 'normal' ? 'moved' : 'default'}>
                            {urg}
                          </Lozenge>
                          {i.labels?.includes('escalated') && (
                            <Lozenge appearance="removed" isBold>
                              Escalated
                            </Lozenge>
                          )}
                        </Inline>
                      ),
                    },
                    { key: 'age', content: ageLabel(i.created) },
                    {
                      key: 'assignee',
                      content: i.assigneeId ? <User accountId={i.assigneeId} /> : i.assignee ?? 'Unassigned',
                    },
                    { key: 'key', content: <Link href={`/browse/${i.key}`}>{i.key}</Link> },
                  ],
                };
              })}
              emptyView={<Text>No open guest issues.</Text>}
            />
          </Stack>

          {day.repeatFaults?.length > 0 && (
            <Stack space="space.100">
              <Heading size="small">Repeat faults (last 30 days)</Heading>
              <Stack space="space.100">
                {day.repeatFaults.map((rf: any) => (
                  <Box key={`${rf.unitId}-${rf.category}`} padding="space.150" backgroundColor="color.background.neutral">
                    <Inline space="space.100" alignBlock="center">
                      <Lozenge appearance="moved">{`${rf.count}x ${rf.categoryLabel}`}</Lozenge>
                      <Text>{`${rf.unitName}${rf.propertyName ? ` (${rf.propertyName})` : ''}`}</Text>
                      {rf.keys.map((k: string) => (
                        <Link key={k} href={`/browse/${k}`}>
                          {k}
                        </Link>
                      ))}
                    </Inline>
                  </Box>
                ))}
              </Stack>
            </Stack>
          )}
        </Stack>
      )}
    </Stack>
  );
}

// ---------- Setup tab ----------

function SetupTab() {
  const [setup, setSetup] = useState<any>(null);
  const [error, setError] = useState<string>();
  const [form, setForm] = useState<any>({});
  const [busy, setBusy] = useState<string>();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [msg, setMsg] = useState<MsgState>();
  const [checks, setChecks] = useState<any[]>();
  const [memberNames, setMemberNames] = useState<{ cleaning: string[]; repairs: string[] }>({ cleaning: [], repairs: [] });

  const load = async () => {
    try {
      const s: any = await call('getSetup');
      setSetup(s);
      setForm({
        projectKey: s.settings.projectKey,
        spaceKey: s.settings.spaceKey,
        cleaningTeamId: s.settings.cleaningTeamId ?? '',
        repairsTeamId: s.settings.repairsTeamId ?? '',
        cleaners: s.settings.cleaners ?? [],
        fixers: s.settings.fixers ?? [],
        morningRoutine: s.settings.morningRoutine !== false,
        morningHour: s.settings.morningHour ?? 7,
        autoPlanCleanings: s.settings.autoPlanCleanings !== false,
        escalateAfterHours: s.settings.escalateAfterHours ?? 2,
      });
      setMemberNames(s.memberNames ?? { cleaning: [], repairs: [] });
    } catch (e) {
      setError(String(e));
    }
  };
  useEffect(() => {
    load();
  }, []);

  const qs = useQuickStart({
    projectKey: form.projectKey,
    spaceKey: form.spaceKey,
    onComplete: load,
  });

  const pickTeam = async (role: 'cleaning' | 'repairs', teamId: string) => {
    if (role === 'cleaning') setForm({ ...form, cleaningTeamId: teamId });
    else setForm({ ...form, repairsTeamId: teamId });
    if (!teamId) {
      setMemberNames((prev) => ({ ...prev, [role]: [] }));
      return;
    }
    try {
      const names: string[] = await call('getTeamMembers', { teamId });
      setMemberNames((prev) => ({ ...prev, [role]: names }));
    } catch {
      setMemberNames((prev) => ({ ...prev, [role]: [] }));
    }
  };

  const run = async (name: string, label: string, payload: Record<string, unknown> = {}) => {
    setBusy(name);
    setMsg(undefined);
    try {
      const r: any = await call(name, payload);
      if (name === 'checkConnections') setChecks(r);
      else if (name === 'loadSample')
        setMsg({
          kind: r.warnings.length ? 'information' : 'success',
          text:
            `Loaded ${r.properties} properties, ${r.units} units and ${r.bookings} bookings. ` +
            `House manual pages: ${r.pagesCreated} created, ${r.pagesReused} reused. ` +
            `Guest issues created: ${r.issuesCreated.length}${r.issuesCreated.length ? ` (${r.issuesCreated.join(', ')})` : ''}. ` +
            (r.warnings.length ? `Notes: ${r.warnings.join(' ')}` : ''),
        });
      else if (name === 'resetSample')
        setMsg({
          kind: r.warnings?.length ? 'information' : 'success',
          text:
            `Cleared ${r.kvsDeleted} stored entries` +
            (r.issuesDeleted ? `, deleted ${r.issuesDeleted} Jira work item(s)` : '') +
            (r.issuesClosed ? `, closed ${r.issuesClosed} Jira work item(s)` : '') +
            (r.pagesDeleted ? `, deleted ${r.pagesDeleted} Confluence page(s)` : '') +
            '.' +
            (r.warnings?.length ? ` Notes: ${r.warnings.join(' ')}` : ''),
        });
      else if (name === 'runEscalations') setMsg({ kind: r.ok ? 'success' : 'error', text: r.message });
      else if (name === 'runMorningRoutine')
        setMsg({
          kind: r.ok ? 'success' : 'error',
          text: r.message,
          link: r.briefUrl ? { href: r.briefUrl, label: 'Daily brief' } : undefined,
        });
      else setMsg({ kind: 'success', text: `${label} done.` });
      await load();
    } catch (e) {
      setMsg({ kind: 'error', text: `${String(e)}. Check permissions in Setup and try again.` });
    } finally {
      setBusy(undefined);
    }
  };

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load Setup">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!setup) return <Spinner label="Loading" />;

  const projectOptions = setup.projects.map((p: any) => ({ label: `${p.name} (${p.key})`, value: p.key }));
  const spaceOptions = setup.spaces.map((s: any) => ({ label: `${s.name} (${s.key})`, value: s.key }));
  const teamOptions = (setup.teams ?? []).map((t: any) => ({
    label: t.memberCount !== undefined ? `${t.name} (${t.memberCount})` : t.name,
    value: t.id,
  }));
  const hourOptions = Array.from({ length: 24 }, (_, h) => ({
    label: `${String(h).padStart(2, '0')}:00`,
    value: h,
  }));
  const escalateOptions = [1, 2, 3, 4, 6].map((h) => ({ label: `Escalate after ${h} hour${h > 1 ? 's' : ''}`, value: h }));
  const asIds = (v: any): string[] => (Array.isArray(v) ? v.map((u) => u.id) : v?.id ? [v.id] : []);

  return (
    <Stack space="space.300">
      <SectionMessage appearance="information" title="For judges">
        <Text>
          Press Quick start. It creates a Host Desk project and space, picks your teams and loads sample rentals. Then
          open Rovo Chat and pick Host Desk.
        </Text>
      </SectionMessage>

      <Stack space="space.100">
        <Inline spread="space-between" alignBlock="center">
          <Heading size="small">Quick start</Heading>
          <LoadingButton appearance="primary" isLoading={qs.running} onClick={qs.start}>
            Quick start
          </LoadingButton>
        </Inline>
        {qs.started && <QuickStartResults steps={qs.steps} checks={qs.checks} />}
      </Stack>

      {msg && <StatusMessage msg={msg} />}

      <Stack space="space.100">
        <Heading size="small">1. Where Host Desk works</Heading>
        <Text>Pick the Jira project for guest issues and cleanings, and the Confluence space for house manuals.</Text>
        <Select
          placeholder="Jira project"
          options={projectOptions}
          value={projectOptions.find((o: any) => o.value === form.projectKey)}
          onChange={(o: any) => setForm({ ...form, projectKey: o?.value })}
        />
        <Select
          placeholder="Confluence space"
          options={spaceOptions}
          value={spaceOptions.find((o: any) => o.value === form.spaceKey)}
          onChange={(o: any) => setForm({ ...form, spaceKey: o?.value })}
        />
      </Stack>

      <Stack space="space.100">
        <Heading size="small">2. Who cleans and who fixes</Heading>
        <Text>
          Pick a team from Teamwork Graph, paste a team link, or select fallback people below.
        </Text>
        {teamOptions.length > 0 && (
          <Select
            placeholder="Cleaning team"
            options={teamOptions}
            value={teamOptions.find((o: any) => o.value === form.cleaningTeamId)}
            onChange={(o: any) => pickTeam('cleaning', o?.value ?? '')}
          />
        )}
        <Textfield
          placeholder="Paste a cleaning team link or id"
          value={form.cleaningTeamId}
          onChange={(e: any) => pickTeam('cleaning', e.target.value)}
        />
        {memberNames.cleaning.length > 0 && (
          <Text size="small">{`Cleaning members: ${memberNames.cleaning.join(', ')}`}</Text>
        )}
        <UserPicker
          label="Cleaners (fallback)"
          name="cleaners"
          isMulti
          defaultValue={form.cleaners}
          onChange={(v: any) => setForm({ ...form, cleaners: asIds(v) })}
        />
        {teamOptions.length > 0 && (
          <Select
            placeholder="Repairs team"
            options={teamOptions}
            value={teamOptions.find((o: any) => o.value === form.repairsTeamId)}
            onChange={(o: any) => pickTeam('repairs', o?.value ?? '')}
          />
        )}
        <Textfield
          placeholder="Paste a repairs team link or id"
          value={form.repairsTeamId}
          onChange={(e: any) => pickTeam('repairs', e.target.value)}
        />
        {memberNames.repairs.length > 0 && (
          <Text size="small">{`Repairs members: ${memberNames.repairs.join(', ')}`}</Text>
        )}
        <UserPicker
          label="Repairs people (fallback)"
          name="fixers"
          isMulti
          defaultValue={form.fixers}
          onChange={(v: any) => setForm({ ...form, fixers: asIds(v) })}
        />
      </Stack>

      <Stack space="space.100">
        <Heading size="small">3. Morning routine schedule</Heading>
        <Text>Runs hourly and triggers once per day at or after the chosen local hour.</Text>
        <Inline space="space.200" alignBlock="center">
          <Toggle
            id="morning-routine-toggle"
            label="Enable morning routine"
            isChecked={Boolean(form.morningRoutine)}
            onChange={(e: any) => setForm({ ...form, morningRoutine: Boolean(e?.target?.checked) })}
          />
          <Text>Enable morning routine</Text>
          <Toggle
            id="auto-plan-toggle"
            label="Auto-plan cleanings"
            isChecked={Boolean(form.autoPlanCleanings)}
            onChange={(e: any) => setForm({ ...form, autoPlanCleanings: Boolean(e?.target?.checked) })}
          />
          <Text>Auto-plan cleanings</Text>
        </Inline>
        <Select
          placeholder="Morning routine hour"
          options={hourOptions}
          value={hourOptions.find((o) => o.value === Number(form.morningHour ?? 7))}
          onChange={(o: any) => setForm({ ...form, morningHour: Number(o?.value ?? 7) })}
        />
        <Text>
          Every hour Host Desk also checks urgent guest issues. One still in To Do after the time below gets a comment,
          moves to Highest priority and is flagged on Today.
        </Text>
        <Select
          placeholder="Escalate urgent issues after"
          options={escalateOptions}
          value={escalateOptions.find((o) => o.value === Number(form.escalateAfterHours ?? 2))}
          onChange={(o: any) => setForm({ ...form, escalateAfterHours: Number(o?.value ?? 2) })}
        />
      </Stack>

      <Inline space="space.100">
        <LoadingButton appearance="primary" isLoading={busy === 'saveSetup'} onClick={() => run('saveSetup', 'Save', form)}>
          Save settings
        </LoadingButton>
        <LoadingButton isLoading={busy === 'checkConnections'} onClick={() => run('checkConnections', 'Check')}>
          Check connections
        </LoadingButton>
        <LoadingButton isLoading={busy === 'runMorningRoutine'} onClick={() => run('runMorningRoutine', 'Morning routine')}>
          Run morning routine now
        </LoadingButton>
        <LoadingButton isLoading={busy === 'runEscalations'} onClick={() => run('runEscalations', 'Urgent check')}>
          Check urgent issues now
        </LoadingButton>
      </Inline>

      {checks && <ChecksTable checks={checks} />}

      <Stack space="space.100">
        <Heading size="small">4. Sample rentals</Heading>
        <Text>
          Adds 4 fictional properties in Mohali, Chandigarh and Kasauli (19 units), two and a half weeks of bookings
          around today, one house manual page per property and two open guest issues. Save settings first.
        </Text>
        <Inline space="space.100">
          <LoadingButton appearance="primary" isLoading={busy === 'loadSample'} onClick={() => run('loadSample', 'Load')}>
            Load sample rentals
          </LoadingButton>
          <LoadingButton appearance="subtle" isLoading={busy === 'resetSample'} onClick={() => setConfirmRemove(true)}>
            Remove all sample data
          </LoadingButton>
        </Inline>
        <ModalTransition>
          {confirmRemove && (
            <Modal onClose={() => setConfirmRemove(false)}>
              <ModalHeader>
                <ModalTitle>Remove all sample data</ModalTitle>
              </ModalHeader>
              <ModalBody>
                <Text>
                  This removes stored properties and bookings, Host Desk Jira sample, turnover, move and manual-gap
                  items in this project, and Host Desk Confluence house manuals and daily briefs. Your settings are
                  kept, and non-Host Desk work is never deleted.
                </Text>
              </ModalBody>
              <ModalFooter>
                <Button appearance="subtle" onClick={() => setConfirmRemove(false)}>
                  Cancel
                </Button>
                <LoadingButton
                  appearance="danger"
                  isLoading={busy === 'resetSample'}
                  onClick={async () => {
                    setConfirmRemove(false);
                    await run('resetSample', 'Remove');
                  }}
                >
                  Remove all sample data
                </LoadingButton>
              </ModalFooter>
            </Modal>
          )}
        </ModalTransition>
        {setup.sampleLoadedAt && <Text size="small">{`Last loaded ${setup.sampleLoadedAt}.`}</Text>}
        {setup.properties.map((p: any) => (
          <Inline key={p.name} space="space.100">
            <Text>{`${p.name}: ${p.units} units`}</Text>
            {p.manualPageUrl && <Link href={p.manualPageUrl}>House manual</Link>}
          </Inline>
        ))}
      </Stack>
    </Stack>
  );
}

// ---------- Manual tab ----------

function ManualTab() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string>();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [propChoice, setPropChoice] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string>();
  const [msg, setMsg] = useState<MsgState>();

  const load = async () => {
    setError(undefined);
    try {
      setData(await call('getManualGaps'));
    } catch (e) {
      setError(String(e));
    }
  };
  useEffect(() => {
    load();
  }, []);

  const addAnswer = async (g: any) => {
    const answer = (answers[g.id] ?? '').trim();
    const property = propChoice[g.id] || g.propertyId;
    if (!answer) {
      setMsg({ kind: 'error', text: 'Write an answer before adding it to the manual.' });
      return;
    }
    if (!property && !g.unit) {
      setMsg({ kind: 'error', text: 'Pick which property this belongs to.' });
      return;
    }
    setBusyId(g.id);
    setMsg(undefined);
    try {
      const r: any = await call('addToManual', {
        gapId: g.id,
        property,
        unit: g.unit,
        question: g.question,
        answer,
      });
      setMsg({
        kind: r.ok ? 'success' : 'error',
        text: r.message,
        link: r.url ? { href: r.url, label: 'House manual' } : undefined,
      });
      if (r.ok) {
        setAnswers((prev) => ({ ...prev, [g.id]: '' }));
        await load();
      }
    } catch (e) {
      setMsg({ kind: 'error', text: String(e) });
    } finally {
      setBusyId(undefined);
    }
  };

  const askOwner = async (g: any) => {
    const property = propChoice[g.id] || g.propertyId;
    if (!property && !g.unit) {
      setMsg({ kind: 'error', text: 'Pick which property this belongs to.' });
      return;
    }
    setBusyId(`ask-${g.id}`);
    setMsg(undefined);
    try {
      const r: any = await call('requestManualAnswer', {
        gapId: g.id,
        property,
        unit: g.unit,
        question: g.question,
      });
      setMsg({
        kind: r.ok ? 'success' : 'error',
        text: r.message,
        link: r.url ? { href: r.url, label: r.issueKey || 'View item' } : undefined,
      });
      if (r.ok) await load();
    } catch (e) {
      setMsg({ kind: 'error', text: String(e) });
    } finally {
      setBusyId(undefined);
    }
  };

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load manual gaps">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!data) return <Spinner label="Loading" />;

  const propOptions = (data.properties ?? []).map((p: any) => ({ label: p.name, value: p.id }));

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center">
        <Heading size="medium">House manual gaps</Heading>
        <Button onClick={load}>Refresh</Button>
      </Inline>
      {msg && <StatusMessage msg={msg} />}
      {!data.gaps.length ? (
        <SectionMessage appearance="success">
          <Text>No open house manual gaps right now.</Text>
        </SectionMessage>
      ) : (
        <Stack space="space.200">
          {data.gaps.map((g: any) => (
            <Box key={g.id} padding="space.150" backgroundColor="color.background.neutral">
              <Stack space="space.100">
                <Inline space="space.100" alignBlock="center">
                  <Heading size="xsmall">{g.question}</Heading>
                  <Lozenge appearance={g.status === 'asked' ? 'inprogress' : 'moved'}>
                    {g.status === 'asked' ? 'asked owner' : g.status}
                  </Lozenge>
                  <Lozenge>{`Asked ${g.count}x`}</Lozenge>
                </Inline>
                <Inline space="space.100" alignBlock="center">
                  <Text size="small">{`${g.propertyName}${g.unit ? ` · ${g.unit}` : ''}`}</Text>
                  {g.taskKey && <Link href={`/browse/${g.taskKey}`}>{g.taskKey}</Link>}
                </Inline>
                {!g.propertyId && propOptions.length > 0 && (
                  <Select
                    placeholder="Pick property"
                    options={propOptions}
                    value={propOptions.find((o: any) => o.value === propChoice[g.id])}
                    onChange={(o: any) => setPropChoice((prev) => ({ ...prev, [g.id]: o?.value ?? '' }))}
                  />
                )}
                {/* Uncontrolled on purpose: a controlled value round-trips through the UI Kit bridge, and
                    keystrokes that arrive before it returns are dropped (fast typing kept only the last
                    character). The box keeps its own text; we only read it. The card unmounts once answered. */}
                <TextArea
                  key={`answer-${g.id}`}
                  placeholder="Write the confirmed answer to add to the house manual"
                  defaultValue=""
                  onChange={(e: any) => {
                    const v = e?.target?.value ?? '';
                    setAnswers((prev) => ({ ...prev, [g.id]: v }));
                  }}
                />
                <Inline space="space.100">
                  <LoadingButton
                    appearance="primary"
                    isLoading={busyId === g.id}
                    onClick={() => addAnswer(g)}
                  >
                    Add to manual
                  </LoadingButton>
                  <LoadingButton
                    isLoading={busyId === `ask-${g.id}`}
                    onClick={() => askOwner(g)}
                  >
                    Ask page owner
                  </LoadingButton>
                </Inline>
              </Stack>
            </Box>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

// ---------- Activity tab ----------

function ActivityTab() {
  const [items, setItems] = useState<any[] | null>(null);
  const [error, setError] = useState<string>();

  const load = async () => {
    setError(undefined);
    try {
      setItems(await call('getActivity'));
    } catch (e) {
      setError(String(e));
    }
  };
  useEffect(() => {
    load();
  }, []);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load activity">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!items) return <Spinner label="Loading" />;

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center">
        <Heading size="medium">Recent activity</Heading>
        <Button onClick={load}>Refresh</Button>
      </Inline>
      {!items.length ? (
        <Text size="small">No activity recorded yet.</Text>
      ) : (
        <Stack space="space.100">
          {items.map((a: any, idx: number) => (
            <Inline key={`${a.at}-${idx}`} space="space.100" alignBlock="center">
              <Text size="small">{a.local ?? String(a.at).slice(0, 16).replace('T', ' ')}</Text>
              <Lozenge appearance={a.actor === 'trigger' ? 'inprogress' : a.actor === 'rovo' ? 'moved' : 'default'}>
                {a.actor}
              </Lozenge>
              <Text>{a.text}</Text>
              {a.issueKey && <Link href={`/browse/${a.issueKey}`}>{a.issueKey}</Link>}
              {!a.issueKey && a.url && (
                <Link href={a.url}>{a.kind === 'morning-routine' ? 'Daily brief' : 'View page'}</Link>
              )}
            </Inline>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

// ---------- App ----------

function App() {
  return (
    <Box padding="space.200">
      <Stack space="space.200">
        <Heading size="xlarge">Host Desk</Heading>
        <Tabs id="host-desk-tabs" shouldUnmountTabPanelOnChange>
          <TabList>
            <Tab>Today</Tab>
            <Tab>Activity</Tab>
            <Tab>Manual</Tab>
            <Tab>Setup</Tab>
          </TabList>
          <TabPanel>
            <Box paddingBlock="space.200">
              <TodayTab />
            </Box>
          </TabPanel>
          <TabPanel>
            <Box paddingBlock="space.200">
              <ActivityTab />
            </Box>
          </TabPanel>
          <TabPanel>
            <Box paddingBlock="space.200">
              <ManualTab />
            </Box>
          </TabPanel>
          <TabPanel>
            <Box paddingBlock="space.200">
              <SetupTab />
            </Box>
          </TabPanel>
        </Tabs>
      </Stack>
    </Box>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
