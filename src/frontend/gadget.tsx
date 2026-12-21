// Jira dashboard gadget (jira:dashboardGadget, UI Kit): a small "Host Desk today"
// card. Same numbers as the Today screen, from the getGadget resolver.

import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke, router } from '@forge/bridge';
import { STATE_WORD, TILE_LOZENGE } from './unitBoard';

function Num({ label, value }: { label: string; value: number | string }) {
  return (
    <Box padding="space.100" backgroundColor="color.background.neutral" xcss={{ borderRadius: 'border.radius' }}>
      <Stack space="space.025">
        <Heading size="medium">{String(value)}</Heading>
        <Text size="small">{label}</Text>
      </Stack>
    </Box>
  );
}

function Gadget() {
  const [data, setData] = useState<any>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    (invoke('getGadget') as Promise<any>)
      .then((r) => (r?.ok ? setData(r.data) : setError(r?.error ?? 'Unknown error')))
      .catch((e) => setError(String(e)));
  }, []);

  const openToday = () => router.navigate({ target: 'module', moduleKey: 'host-desk-today' } as any);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load Host Desk">
        <Text>{`${error}. Open Apps > Host Desk > Setup and press Check connections.`}</Text>
      </SectionMessage>
    );
  }
  if (!data) return <Spinner label="Loading" />;
  if (data.needsSetup) {
    return (
      <Stack space="space.100">
        <Text>Host Desk is not set up yet.</Text>
        <Button appearance="primary" onClick={openToday}>
          Open Host Desk
        </Button>
      </Stack>
    );
  }

  return (
    <Stack space="space.150">
      <Text weight="medium">{data.dateLabel}</Text>
      {data.escalated.length > 0 && (
        <SectionMessage appearance="error" title={`${data.escalated.length} escalated urgent issue(s)`}>
          <Inline space="space.100" shouldWrap>
            {data.escalated.map((i: any) => (
              <Link key={i.key} href={`/browse/${i.key}`}>
                {i.key}
              </Link>
            ))}
          </Inline>
        </SectionMessage>
      )}
      {data.risks.length > 0 && (
        <SectionMessage appearance="warning" title={`${data.risks.length} at-risk arrival(s)`}>
          <Text>{data.risks.map((r: any) => `${r.unit} (${r.property})`).join(', ')}</Text>
        </SectionMessage>
      )}
      <Inline space="space.100" shouldWrap>
        <Num label="Check-outs" value={data.totals.checkOuts} />
        <Num label="Check-ins" value={data.totals.checkIns} />
        <Num label="Occupied tonight" value={`${data.totals.occupiedTonight}/${data.totals.units}`} />
        <Num label={data.urgent ? `Open issues, ${data.urgent} urgent` : 'Open issues'} value={data.openIssues} />
      </Inline>
      <Inline space="space.075" shouldWrap>
        {Object.keys(STATE_WORD).map((st) => (
          <Lozenge key={st} appearance={TILE_LOZENGE[st]}>{`${STATE_WORD[st]} ${data.counts[st] ?? 0}`}</Lozenge>
        ))}
      </Inline>
      <Button appearance="primary" onClick={openToday}>
        Open Today
      </Button>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Gadget />
  </React.StrictMode>,
);
