// Unit board tiles shared by the Today screen, the Jira dashboard gadget and
// the Confluence unit status macro. State logic lives in src/lib/board.ts.

import React from 'react';
import { Box, Inline, Lozenge, Pressable, Stack, Text } from '@forge/react';

const TILE_BG: Record<string, string> = {
  ready: 'color.background.success',
  cleaning: 'color.background.warning',
  issue: 'color.background.danger',
  occupied: 'color.background.information',
  vacant: 'color.background.neutral',
};
export const TILE_LOZENGE: Record<string, 'success' | 'moved' | 'removed' | 'inprogress' | 'default'> = {
  ready: 'success',
  cleaning: 'moved',
  issue: 'removed',
  occupied: 'inprogress',
  vacant: 'default',
};
const STATE_ORDER = ['ready', 'cleaning', 'issue', 'occupied', 'vacant'];
export const STATE_WORD: Record<string, string> = {
  ready: 'Ready',
  cleaning: 'Cleaning',
  issue: 'Issue',
  occupied: 'Occupied',
  vacant: 'Vacant',
};

export function UnitBoard({ tiles, onOpen }: { tiles: any[]; onOpen?: (t: any) => void }) {
  const groups: { property: string; tiles: any[] }[] = [];
  for (const t of tiles) {
    let g = groups.find((x) => x.property === t.property);
    if (!g) {
      g = { property: t.property, tiles: [] };
      groups.push(g);
    }
    g.tiles.push(t);
  }
  const counts = STATE_ORDER.map((st) => ({ st, n: tiles.filter((t) => t.state === st).length }));
  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        {counts.map((c) => (
          <Lozenge key={c.st} appearance={TILE_LOZENGE[c.st]}>{`${STATE_WORD[c.st]} ${c.n}`}</Lozenge>
        ))}
      </Inline>
      {groups.map((g) => (
        <Stack key={g.property} space="space.075">
          <Text weight="medium">{g.property}</Text>
          <Inline space="space.100" rowSpace="space.100" shouldWrap>
            {g.tiles.map((t) => {
              const urgent = t.issues?.some((i: any) => i.urgent);
              const escalated = t.issues?.some((i: any) => i.escalated);
              const label = escalated ? 'Escalated' : urgent ? 'Urgent issue' : STATE_WORD[t.state];
              const inner = (
                <Stack space="space.050">
                  <Text weight="bold">{t.unit}</Text>
                  <Text size="small">{label}</Text>
                </Stack>
              );
              const look = { borderRadius: 'border.radius', width: '132px' } as const;
              // Read-only places (the Confluence macro) get plain tiles, not faded disabled buttons.
              return onOpen ? (
                <Pressable
                  key={t.unitId}
                  backgroundColor={TILE_BG[t.state] as any}
                  padding="space.100"
                  xcss={look}
                  onClick={() => onOpen(t)}
                >
                  {inner}
                </Pressable>
              ) : (
                <Box key={t.unitId} backgroundColor={TILE_BG[t.state] as any} padding="space.100" xcss={look}>
                  {inner}
                </Box>
                );
            })}
          </Inline>
        </Stack>
      ))}
    </Stack>
  );
}

