export type Limit = { kind: string; percentUsed: number; resetsAt?: string }

export type Snapshot = {
  context: { tokens?: number; window: number; percent?: number }
  rateLimits: Limit[]
  cost?: { usd: number; hasUnknownPrice?: true }
  promptCache?: { isWarm: boolean; expiresAt?: number; recacheTokens?: number }
}

declare module 'claude-code' {
  interface PluginState {
    'barra-utilizzo': { usage: Snapshot | null; now: number; isOpen: boolean }
  }
}
