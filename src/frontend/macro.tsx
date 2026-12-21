// Confluence macro (UI Kit): live unit status for the property whose house
// manual page it sits on. Unit states only, no guest details.
// Data comes from the getUnitStatus resolver; tiles from ./unitBoard.

import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Inline, Link, SectionMessage, Spinner, Stack, Text, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';
import { UnitBoard } from './unitBoard';

function UnitStatus() {
  const context = useProductContext();
  const pageId = (context as any)?.extension?.content?.id;
  const [data, setData] = useState<any>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!context) return;
    (invoke('getUnitStatus') as Promise<any>)
      .then((r) => (r?.ok ? setData(r.data) : setError(r?.error ?? 'Unknown error')))
      .catch((e) => setError(String(e)));
  }, [context, pageId]);

  if (error) {
    return (
      <SectionMessage appearance="warning" title="Live unit status is not available">
        <Text>{`${error}. Open Host Desk in Jira and press Check connections in Setup.`}</Text>
      </SectionMessage>
    );
  }
  if (!data) return <Spinner label="Loading unit status" />;
  if (data.notManual) {
    return <Text>Host Desk unit status shows on house manual pages that Host Desk created.</Text>;
  }
  if (!data.board?.length) return <Text>No units found for this property.</Text>;

  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Text weight="bold">{`Live unit status${data.property ? `, ${data.property}` : ''}`}</Text>
        <Text size="small">{data.dateLabel}</Text>
        {data.todayUrl && <Link href={data.todayUrl}>Open Host Desk Today</Link>}
      </Inline>
      <UnitBoard tiles={data.board} />
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <UnitStatus />
  </React.StrictMode>,
);
