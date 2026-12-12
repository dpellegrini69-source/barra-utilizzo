import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Snapshot } from '../types'

const usage = atom({ plugin: 'barra-utilizzo', key: 'usage' } as const, null)
const now = atom({ plugin: 'barra-utilizzo', key: 'now' } as const, 0)
const isOpen = atom({ plugin: 'barra-utilizzo', key: 'isOpen' } as const, false)

const HANDOFF =
  'Scrivi un handoff di questa sessione da incollare in una nuova chat: obiettivo, ' +
  'cosa è stato fatto, decisioni prese, file e percorsi rilevanti, stato attuale e prossimi passi.'

function tokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`
  return String(n)
}

function span(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000))
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  const mm = m % 60
  if (d > 0) return `${d}g${h}h`
  if (h > 0) return `${h}h${String(mm).padStart(2, '0')}`
  return `${mm}m`
}

function level(percent: number): 'success' | 'warning' | 'error' {
  return percent >= 80 ? 'error' : percent >= 50 ? 'warning' : 'success'
}

function meter(percent: number, width: number): [string, string] {
  const full = Math.round((Math.min(100, Math.max(0, percent)) / 100) * width)
  return ['━'.repeat(full), '━'.repeat(width - full)]
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const u = await $.session.usage()
    const snap: Snapshot = {
      context: { tokens: u.context.tokens, window: u.context.window, percent: u.context.percent },
      rateLimits: u.rateLimits,
      cost: u.cost,
      promptCache: u.promptCache,
    }
    await update($, usage, () => snap)
    const t0 = await $.clock.now()
    await update($, now, () => t0)
    $.clock.every(30_000, async () => {
      const t = await $.clock.now()
      await update($, now, () => t)
    })
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const snap: Snapshot = {
      context: { tokens: e.context.tokens, window: e.context.window, percent: e.context.percent },
      rateLimits: e.rateLimits,
      cost: e.cost,
      promptCache: e.promptCache,
    }
    await update($, usage, () => snap)
    const t = await $.clock.now()
    await update($, now, () => t)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const u = await read($, usage)
    if (e.props.hasSurvey || u === null) return next(e)

    const t = await read($, now)
    const open = await read($, isOpen)
    const { Box, Button, Text } = $.ui.resolve(e)

    const cache = u.promptCache
    const cacheLeft = cache?.expiresAt !== undefined ? cache.expiresAt - t : 0
    const isWarm = cache?.isWarm === true && cacheLeft > 0
    const pct = u.context.percent ?? 0
    const fiveHour = u.rateLimits.find(x => x.kind === 'five_hour')
    const week = u.rateLimits.find(x => x.kind === 'seven_day')

    const Meter = (p: { percent: number; width: number }) => {
      const [filled, empty] = meter(p.percent, p.width)
      return (
        <Text>
          <Text color={level(p.percent)}>{filled}</Text>
          <Text color="subtle">{empty}</Text>
        </Text>
      )
    }

    const Limit = (p: { name: string; limit: typeof fiveHour }) => {
      if (!p.limit) return null
      const used = Math.round(p.limit.percentUsed)
      return (
        <Box flexDirection="row" columnGap={1} alignItems="center">
          <Text dimColor>{p.name}</Text>
          <Meter percent={used} width={6} />
          <Text bold tabular color={level(used)}>
            {used}%
          </Text>
          {p.limit.resetsAt ? (
            <Text dimColor tabular>
              ↻{span(Date.parse(p.limit.resetsAt) - t)}
            </Text>
          ) : null}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" rowGap={1}>
        <Box
          flexDirection="row"
          flexWrap="wrap"
          justifyContent="space-between"
          alignItems="center"
          columnGap={2}
        >
          <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={3}>
            <Box flexDirection="row" columnGap={1}>
              <Text color={isWarm ? 'success' : 'inactive'}>●</Text>
              <Text dimColor>cache</Text>
              <Text bold tabular color={isWarm ? 'success' : 'inactive'}>
                {isWarm ? span(cacheLeft) : 'fredda'}
              </Text>
            </Box>
            <Box flexDirection="row" columnGap={1} alignItems="center">
              <Text dimColor>contesto</Text>
              <Text bold tabular>
                {u.context.tokens !== undefined ? tokens(u.context.tokens) : '–'}
              </Text>
              <Meter percent={pct} width={10} />
              <Text bold tabular color={level(pct)}>
                {pct}%
              </Text>
            </Box>
            <Limit name="5h" limit={fiveHour} />
            <Limit name="settimana" limit={week} />
            {u.cost ? (
              <Box flexDirection="row" columnGap={1}>
                <Text dimColor>costo API</Text>
                <Text bold tabular>
                  ${u.cost.usd.toFixed(2)}
                  {u.cost.hasUnknownPrice ? '*' : ''}
                </Text>
              </Box>
            ) : null}
          </Box>
          <Box flexDirection="row" columnGap={1}>
            <Button
              key="handoff"
              label="handoff"
              hotkey="h"
              variant="primary"
              onPress={() => $.prompt.submit({ text: HANDOFF, asUser: true })}
            />
            <Button
              key="dettagli"
              label={open ? 'chiudi' : 'dettagli'}
              hotkey="d"
              variant="secondary"
              onPress={() => update($, isOpen, v => !v)}
            />
          </Box>
        </Box>
        {open ? (
          <Box
            flexDirection="column"
            borderStyle="round"
            borderColor="subtle"
            paddingX={1}
          >
            <Box flexDirection="row" columnGap={1}>
              <Text dimColor>Contesto </Text>
              <Text tabular>
                {u.context.tokens?.toLocaleString('it-IT') ?? '–'} di{' '}
                {u.context.window.toLocaleString('it-IT')} token
              </Text>
            </Box>
            <Box flexDirection="row" columnGap={1}>
              <Text dimColor>Cache    </Text>
              <Text>
                {isWarm ? `calda, scade tra ${span(cacheLeft)}` : 'fredda'}
                {cache?.recacheTokens !== undefined
                  ? ` · se scade si riscrivono ${tokens(cache.recacheTokens)} token`
                  : ''}
              </Text>
            </Box>
            {u.rateLimits.map(r => (
              <Box key={r.kind} flexDirection="row" columnGap={1}>
                <Text dimColor>
                  {r.kind === 'five_hour' ? '5 ore    ' : r.kind === 'seven_day' ? 'Settimana' : r.kind}
                </Text>
                <Text tabular>
                  {r.percentUsed}% usato
                  {r.resetsAt ? ` · reset ${new Date(r.resetsAt).toLocaleString('it-IT')}` : ''}
                </Text>
              </Box>
            ))}
            <Text dimColor italic>
              Il costo è una stima locale a prezzo di listino, non la fattura.
            </Text>
          </Box>
        ) : null}
      </Box>
    )
  })
}
