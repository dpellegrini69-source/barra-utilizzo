import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Snapshot } from '../types'
import { bandSvg } from './svg'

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
    const isTerminal = e.surface === 'terminal'

    const cache = u.promptCache
    const cacheLeft = cache?.expiresAt !== undefined ? cache.expiresAt - t : 0
    const isWarm = cache?.isWarm === true && cacheLeft > 0
    const pct = u.context.percent ?? 0

    // Mini barra a pillola: Box colorati sulle superfici grafiche, caratteri nel terminale.
    const Bar = (p: { percent: number; width: number }) => {
      const v = Math.min(100, Math.max(0, p.percent))
      const filled = Math.max(v > 0 ? 1 : 0, Math.round((v / 100) * p.width))
      return isTerminal ? (
        <Text>
          <Text color={level(v)}>{'━'.repeat(filled)}</Text>
          <Text color="subtle">{'━'.repeat(p.width - filled)}</Text>
        </Text>
      ) : (
        <Box flexDirection="row" width={p.width} height={1} backgroundColor="subtle">
          <Box width={filled} height={1} backgroundColor={level(v)} />
        </Box>
      )
    }

    const Sep = () => <Text color="subtle"> · </Text>

    // Una voce: etichetta attenuata, valore in evidenza, barra e nota facoltative.
    const Metric = (p: { label: string; value: string; percent?: number; width?: number; note?: string; color?: string }) => (
      <Box flexDirection="row" columnGap={1} alignItems="center">
        <Text dimColor>{p.label}</Text>
        <Text weight="medium" tabular color={p.color}>
          {p.value}
        </Text>
        {p.percent !== undefined ? <Bar percent={p.percent} width={p.width ?? 6} /> : null}
        {p.note ? (
          <Text dimColor tabular size="footnote">
            {p.note}
          </Text>
        ) : null}
      </Box>
    )

    const limit = (kind: string, name: string) => {
      const r = u.rateLimits.find(x => x.kind === kind)
      if (!r) return null
      const used = Math.round(r.percentUsed)
      return (
        <Box key={kind} flexDirection="row" alignItems="center">
          <Sep />
          <Metric
            label={name}
            value={`${used}%`}
            percent={used}
            width={5}
            color={used >= 80 ? 'error' : used >= 50 ? 'warning' : undefined}
            note={r.resetsAt ? `↻ ${span(Date.parse(r.resetsAt) - t)}` : undefined}
          />
        </Box>
      )
    }

    const buttons = (
      <Box flexDirection="column" alignItems="flex-end">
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
          plain
          dimColor
          onPress={() => update($, isOpen, v => !v)}
        />
      </Box>
    )
    const details = open ? (
  <Box flexDirection="column" borderStyle="round" borderColor="subtle" paddingX={1}>
    <Text>
      <Text dimColor>Contesto   </Text>
      {u.context.tokens?.toLocaleString('it-IT') ?? '–'} di {u.context.window.toLocaleString('it-IT')} token
    </Text>
    <Text>
      <Text dimColor>Cache      </Text>
      {isWarm ? `calda, scade tra ${span(cacheLeft)}` : 'fredda'}
      {cache?.recacheTokens !== undefined ? ` · se scade si riscrivono ${tokens(cache.recacheTokens)} token` : ''}
    </Text>
    {u.rateLimits.map(r => (
      <Text key={r.kind}>
        <Text dimColor>{r.kind === 'five_hour' ? '5 ore      ' : r.kind === 'seven_day' ? 'Settimana  ' : `${r.kind} `}</Text>
        {r.percentUsed}% usato
        {r.resetsAt ? ` · reset ${new Date(r.resetsAt).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
      </Text>
    ))}
    <Text dimColor>Il costo è una stima locale, non la fattura.</Text>
  </Box>
) : null

    if (e.surface !== 'terminal') {
      const { Svg } = $.ui.resolve(e)
      const limitData = u.rateLimits
        .filter(r => r.kind === 'five_hour' || r.kind === 'seven_day')
        .map(r => ({
          name: r.kind === 'five_hour' ? '5h' : 'settimana',
          percent: r.percentUsed,
          reset: r.resetsAt ? span(Date.parse(r.resetsAt) - t) : undefined,
        }))
      const g = bandSvg({
        cache: { isWarm, label: isWarm ? span(cacheLeft) : 'fredda' },
        context: {
          percent: pct,
          tokens: u.context.tokens !== undefined ? tokens(u.context.tokens) : undefined,
        },
        limits: limitData,
        cost: u.cost ? `$${u.cost.usd.toFixed(2)}` : undefined,
      })
      const alt =
        `cache ${isWarm ? span(cacheLeft) : 'fredda'}, contesto ${pct}%, ` +
        limitData.map(l => `${l.name} ${Math.round(l.percent)}%`).join(', ') +
        (u.cost ? `, costo $${u.cost.usd.toFixed(2)}` : '')
      return (
        <Box flexDirection="column" rowGap={1}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={2}>
            <Svg source={g.source} alt={alt} width={g.width} height={g.height} />
            {buttons}
          </Box>
          {details}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" rowGap={1}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={2}>
          <Box flexDirection="row" flexWrap="wrap" alignItems="center">
            <Box flexDirection="row" columnGap={1} alignItems="center">
              <Text color={isWarm ? 'success' : 'inactive'}>●</Text>
              <Text dimColor>cache</Text>
              <Text weight="medium" tabular color={isWarm ? 'success' : 'inactive'}>
                {isWarm ? span(cacheLeft) : 'fredda'}
              </Text>
            </Box>
            <Sep />
            <Metric
              label="contesto"
              value={`${pct}%`}
              percent={pct}
              width={9}
              color={pct >= 80 ? 'error' : pct >= 50 ? 'warning' : undefined}
              note={u.context.tokens !== undefined ? tokens(u.context.tokens) : undefined}
            />
            {limit('five_hour', '5h')}
            {limit('seven_day', 'settimana')}
            {u.cost ? (
              <Box flexDirection="row" alignItems="center">
                <Sep />
                <Metric label="costo" value={`$${u.cost.usd.toFixed(2)}`} />
              </Box>
            ) : null}
          </Box>
          {buttons}
        </Box>
        {details}
      </Box>
    )
  })
}
