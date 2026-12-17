// Host Desk issue panel (UI Kit, jira:issuePanel).
// Shows unit/property context, stays, arrival risk, manual hints, recent issues,
// and quick actions ("Ask Host Desk" via rovo.open and "Mark unit ready").

import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  Heading,
  Inline,
  Link,
  LoadingButton,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  useProductContext,
} from '@forge/react';
import { invoke, rovo } from '@forge/bridge';

type Res<T> = { ok: true; data: T } | { ok: false; error: string };

async function call<T>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
  const res = (await invoke(name, payload)) as Res<T>;
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

function Panel() {
  const context = useProductContext();
  const issueKey = (context as any)?.extension?.issue?.key as string | undefined;
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string>();
  const [rovoOk, setRovoOk] = useState(false);
  const [marking, setMarking] = useState(false);

  const load = async () => {
    setError(undefined);
    try {
      setData(await call('getIssueContext', issueKey ? { issueKey } : {}));
    } catch (e) {
      setError(String(e));
    }
  };

  useEffect(() => {
    load();
    rovo
      .isEnabled()
      .then(setRovoOk)
      .catch(() => setRovoOk(false));
  }, [issueKey]);

  const markUnitReady = async () => {
    if (!data) return;
    setMarking(true);
    try {
      await call('markReady', {
        date: data.turnoverDate,
        unitId: data.unitId,
        issueKey: data.issueKey,
        unitName: data.unit,
      });
      await load();
    } catch (e) {
      setError(String(e));
    } finally {
      setMarking(false);
    }
  };

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load Host Desk">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!data) return <Spinner label="Loading" />;
  if (!data.relevant) return <Text>Not a Host Desk item.</Text>;

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Heading size="small">{`${data.unit} · ${data.property}`}</Heading>
        {data.isReady && <Lozenge appearance="success">Ready</Lozenge>}
      </Inline>

      <Inline space="space.100">
        {rovoOk && (
          <Button
            appearance="primary"
            onClick={() =>
              rovo.open({
                type: 'forge',
                agentName: 'Host Desk',
                agentKey: 'host-desk-agent',
                prompt: `Help with ${data.issueKey}: ${data.summary} at ${data.unit}`,
              })
            }
          >
            Ask Host Desk
          </Button>
        )}
        {data.isTurnover && !data.isReady && (
          <LoadingButton isLoading={marking} onClick={markUnitReady}>
            Mark unit ready
          </LoadingButton>
        )}
      </Inline>

      <Stack space="space.050">
        <Text size="small">
          {data.currentStay
            ? `Current guest: ${data.currentStay.guest} (${
                data.currentStay.checksOutToday ? 'Checks out today' : `checks out ${data.currentStay.checkOut}`
              })`
            : 'No guest checked in today.'}
        </Text>
        {data.nextArrival && (
          <Inline space="space.100" alignBlock="center">
            <Text size="small">
              {`Next arrival: ${data.nextArrival.guest} on ${data.nextArrival.checkIn} at ${data.nextArrival.checkInTime}`}
            </Text>
            {data.nextArrival.risk && (
              <Lozenge
                appearance={
                  data.nextArrival.risk.level === 'high'
                    ? 'removed'
                    : data.nextArrival.risk.level === 'medium'
                      ? 'moved'
                      : 'default'
                }
              >
                {`${data.nextArrival.risk.level} risk`}
              </Lozenge>
            )}
          </Inline>
        )}
      </Stack>

      {data.passages?.length > 0 && (
        <Stack space="space.050">
          <Heading size="xsmall">From house manual</Heading>
          {data.passages.map((p: any, idx: number) => (
            <Stack key={`${p.heading}-${idx}`} space="space.050">
              <Text size="small">{`${p.heading}: ${p.text}`}</Text>
              {idx === 0 && p.url && <Link href={p.url}>Open house manual</Link>}
            </Stack>
          ))}
        </Stack>
      )}

      {data.recentIssues?.length > 0 && (
        <Stack space="space.050">
          <Heading size="xsmall">Recent unit issues (90 days)</Heading>
          {data.recentIssues.map((i: any) => (
            <Inline key={i.key} space="space.100" alignBlock="center">
              <Link href={`/browse/${i.key}`}>{i.key}</Link>
              <Text size="small">{`${i.summary} (${i.status})`}</Text>
            </Inline>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Panel />
  </React.StrictMode>,
);
