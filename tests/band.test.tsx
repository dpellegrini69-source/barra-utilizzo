import { expect, test } from 'claude-code/testing'

test('la banda si disegna su ogni superficie', async ($, on) => {
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { tokens: 577000, window: 1000000, percent: 58 },
      rateLimits: [
        { kind: 'five_hour', percentUsed: 4, resetsAt: new Date(Date.now() + 9e6).toISOString() },
        { kind: 'seven_day', percentUsed: 16, resetsAt: new Date(Date.now() + 3.2e8).toISOString() },
      ],
      cost: { usd: 23.25 },
      promptCache: { isWarm: true, expiresAt: Date.now() + 57 * 60000, recacheTokens: 400000 },
    },
  }))
  on('clock.now', () => ({ value: Date.now() }))
  on('clock.every', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['desktop', 'terminal', 'mobile', 'vscode'] as const) {
    const ui = await $.ui.mount({ plugin: 'barra-utilizzo', component: 'AbovePrompt', requestId: 'b', surface, props: { hasSurvey: false, bodyColumns: 120 } } as never)
    const tree = await ui.drawn()
    expect(tree).toBeTruthy()
    const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text).join(' ')
    console.log(surface, '=>', texts)
    if (surface !== 'terminal') {
      const svg = await ui.find({ type: 'Svg' })
      expect(svg).toBeTruthy()
      console.log(surface, 'svg presente')
    }
    await ui.press({ key: 'dettagli' })
    const after = (await ui.findAll({ type: 'Text' })).length
    console.log(surface, 'testi dopo dettagli:', after)
    await ui.unmount()
  }
})
