import { useEffect, useState } from 'react'
import StateMachineGraph from './StateMachineGraph'

type DataMode = 'onpolicy' | 'offpolicy'
type ActiveTab = 'simulator' | 'state_machine'

interface GuardrailStat {
  id: string
  label: string
  passed: number
  total: number
  rate: number
}

interface EpisodeGuardrail {
  id: string
  label: string
  passed: boolean
  detail: string
}

interface PolicyEntry {
  policy: string
  name: string
  mean_f1: number
  exact_match: number
  guardian_ok: number
  validation_ok: number
  approved: number
  avg_turns: number
  offpolicy_misses?: number
  guardrail_rate: number
  guardrails?: GuardrailStat[]
  delta: number
  accepted: boolean
}

interface TurnEntry {
  kind: 'ask' | 'approve'
  question?: string
  requested?: string[]
  reply?: Record<string, string>
  field_count?: number
  source?: 'frozen_log' | 'offpolicy_miss' | 'two_llm_live'
  miss_reason?: string
  agent_message?: string
  user_reply?: string
  guardrail_issues_remaining?: number
}

interface RecordingMeta {
  file: string
  persona_id: string
  age: number
  f1: number
  guardrail_score: number
  exact_match: boolean
  turns: number
  model: string
  recorded_at: string
  elapsed_sec: number
}

interface LLMStatusResponse {
  status: 'idle' | 'running' | 'done' | 'error'
  persona_id: string | null
  model?: string | null
  phase: string
  latest: EpisodeGrade & { model?: string; elapsed_sec?: number; recorded_at?: string; recording_file?: string } | null
  error: string | null
  models?: { id: string; label: string }[]
  recordings: RecordingMeta[]
}

interface EpisodeGrade {
  persona_id: string
  age: number
  f1: number
  exact_match: boolean
  hallucinations: number
  hallucinated_fields?: { field: string; got: string; expected: string }[]
  missing_count: number
  missing_fields?: string[]
  guardian_rule_ok: boolean
  dates_valid: boolean
  email_valid: boolean
  phones_cc_valid: boolean
  guardian_phones_cc_valid?: boolean
  approved: boolean
  turns: number
  opening: string
  turns_log: TurnEntry[]
  guardrails?: EpisodeGuardrail[]
  guardrail_score?: number
  offpolicy_misses?: number
  data_mode?: DataMode
}

interface HeldOutSummary {
  policy: string
  count: number
  lock_hash: string
  mean_f1: number
  exact_match: number
  guardian_ok: number
  validation_ok: number
  approved: number
  guardrail_rate?: number
  guardrails?: GuardrailStat[]
  avg_turns: number
}

interface StatusResponse {
  status: 'idle' | 'running' | 'done' | 'error'
  data_mode?: DataMode
  phase: string
  history: PolicyEntry[]
  held_out_summary?: HeldOutSummary | null
  error: string | null
  logs: string[]
}

const fmtPct = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : `${(v * 100).toFixed(1)}%`

function PolicyChart({ history, selectedPolicy, onSelect }: {
  history: PolicyEntry[]
  selectedPolicy: string | null
  onSelect: (p: string) => void
}) {
  const W = 640, H = 240
  const pad = { l: 48, r: 28, t: 22, b: 36 }
  const cw = W - pad.l - pad.r
  const ch = H - pad.t - pad.b
  const maxI = Math.max(4, history.length - 1)
  const x = (i: number) => pad.l + (i / Math.max(1, maxI)) * cw
  const y = (v: number) => pad.t + ch - Math.max(0, Math.min(1, v)) * ch

  const f1Line = history.map((h, i) => `${x(i)},${y(h.mean_f1)}`).join(' ')
  const grLine = history.map((h, i) => `${x(i)},${y(h.guardrail_rate ?? 0)}`).join(' ')
  const emLine = history.map((h, i) => `${x(i)},${y(h.exact_match)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {[0, 0.25, 0.5, 0.75, 1.0].map((t) => (
        <g key={t}>
          <line x1={pad.l} y1={y(t)} x2={W - pad.r} y2={y(t)} stroke="#25324a" strokeDasharray="2 3" />
          <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fill="#8fa1bc" fontSize={12} fontFamily="ui-monospace, monospace">
            {Math.round(t * 100)}%
          </text>
        </g>
      ))}
      {history.length > 1 && <polyline points={emLine} fill="none" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 4" />}
      {history.length > 1 && <polyline points={grLine} fill="none" stroke="#38bdf8" strokeWidth={2.4} />}
      {history.length > 1 && <polyline points={f1Line} fill="none" stroke="#10b981" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
      {history.map((h, i) => {
        const isSel = selectedPolicy === h.policy
        return (
          <g key={h.policy} style={{ cursor: 'pointer' }} onClick={() => onSelect(h.policy)}>
            <circle cx={x(i)} cy={y(h.exact_match)} r={4} fill="#f59e0b" stroke="#0b0f17" strokeWidth={1.5} />
            <circle cx={x(i)} cy={y(h.guardrail_rate ?? 0)} r={4.5} fill="#38bdf8" stroke="#0b0f17" strokeWidth={1.5} />
            <circle cx={x(i)} cy={y(h.mean_f1)} r={isSel ? 8 : 6} fill="#10b981" stroke="#0b0f17" strokeWidth={2} />
            <text x={x(i)} y={y(h.mean_f1) - 10} textAnchor="middle" fill={isSel ? '#fff' : '#cbd5e1'} fontSize={11} fontWeight={600} fontFamily="ui-monospace, monospace">
              {(h.mean_f1 * 100).toFixed(1)}%
            </text>
            <text x={x(i)} y={H - 12} textAnchor="middle" fill="#8fa1bc" fontSize={11} fontFamily="ui-monospace, monospace">
              {h.policy}
            </text>
          </g>
        )
      })}
      {history.length === 0 && (
        <text x={W / 2} y={H / 2} textAnchor="middle" fill="#64748b" fontSize={14}>
          Pick On-Policy (Live) or Off-Policy (Frozen pi_1) and click Run Hillclimb
        </text>
      )}
    </svg>
  )
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('simulator')
  const [status, setStatus] = useState<StatusResponse | null>(null)
  const [dataMode, setDataMode] = useState<DataMode>('onpolicy')
  const [selectedPolicy, setSelectedPolicy] = useState<string>('pi_4')
  const [episodes, setEpisodes] = useState<EpisodeGrade[]>([])
  const [selectedPersona, setSelectedPersona] = useState<string>('p05_minor_with_bad_date')
  const [llmStatus, setLlmStatus] = useState<LLMStatusResponse | null>(null)
  const [selectedModel, setSelectedModel] = useState<string>('accounts/fireworks/routers/kimi-k3-fast')
  const [selectedRecFile, setSelectedRecFile] = useState<string>('')
  const [replayEp, setReplayEp] = useState<(EpisodeGrade & { model?: string; elapsed_sec?: number; recorded_at?: string; recording_file?: string }) | null>(null)
  const [staticMode, setStaticMode] = useState<boolean>(false)

  useEffect(() => {
    let active = true
    let intervalId: number | undefined

    const loadStatic = async (mode: DataMode) => {
      try {
        const [sRes, lRes] = await Promise.all([
          fetch(`/saved/${mode}/status.json`),
          fetch('/saved/llm/status.json'),
        ])
        if (sRes.ok && active) setStatus(await sRes.json())
        if (lRes.ok && active) {
          const ld: LLMStatusResponse = await lRes.json()
          setLlmStatus(ld)
          const recs = ld.recordings ?? []
          if (recs.length > 0) {
            setSelectedRecFile((prev) => prev || recs[0].file)
          }
        }
      } catch { /* ignore */ }
    }

    const pollLive = async () => {
      try {
        const [res, lres] = await Promise.all([fetch('/api/status'), fetch('/api/llm/status')])
        const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
        if (!res.ok || !isJson) {
          if (active) {
            setStaticMode(true)
            if (intervalId !== undefined) window.clearInterval(intervalId)
            await loadStatic('onpolicy')
          }
          return
        }
        if (active) setStatus(await res.json())
        if (lres.ok && active && (lres.headers.get('content-type') ?? '').includes('application/json')) {
          const ld: LLMStatusResponse = await lres.json()
          setLlmStatus(ld)
          const recs = ld.recordings ?? []
          if (recs.length > 0) {
            setSelectedRecFile((prev) => prev || recs[0].file)
          }
        }
      } catch {
        if (active) {
          setStaticMode(true)
          if (intervalId !== undefined) window.clearInterval(intervalId)
          await loadStatic('onpolicy')
        }
      }
    }

    void pollLive()
    intervalId = window.setInterval(() => { void pollLive() }, 800)
    return () => { active = false; if (intervalId !== undefined) window.clearInterval(intervalId) }
  }, [])

  useEffect(() => {
    const newest = llmStatus?.latest?.recording_file
    if (llmStatus?.status === 'done' && newest) {
      setSelectedRecFile(newest)
    }
  }, [llmStatus?.status, llmStatus?.latest?.recording_file])

  useEffect(() => {
    if (!selectedRecFile) return
    let active = true
    const url = staticMode
      ? `/saved/llm/recordings/${encodeURIComponent(selectedRecFile)}`
      : `/api/llm/recordings/${encodeURIComponent(selectedRecFile)}`
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (active && d) setReplayEp(d) })
      .catch(() => {})
    return () => { active = false }
  }, [selectedRecFile, llmStatus?.recordings?.length, staticMode])

  const handleRun2LLM = async () => {
    const pid = activeEp?.persona_id ?? selectedPersona
    if (staticMode) {
      const recs = llmStatus?.recordings ?? []
      const match = recs.find((r) => r.persona_id === pid) ?? recs[0]
      if (match) setSelectedRecFile(match.file)
      return
    }
    const res = await fetch(
      `/api/llm/run?persona_id=${encodeURIComponent(pid)}&model=${encodeURIComponent(selectedModel)}`,
      { method: 'POST' }
    )
    if (res.ok) setLlmStatus(await res.json())
  }

  const history = status?.history ?? []
  const latest = history[history.length - 1]
  const activePolicyId = history.some((h) => h.policy === selectedPolicy)
    ? selectedPolicy
    : latest?.policy ?? null

  useEffect(() => {
    if (!activePolicyId) return
    let active = true
    const mode = status?.data_mode ?? dataMode
    const url = staticMode
      ? `/saved/${mode}/episodes/${activePolicyId}.json`
      : `/api/episodes/${activePolicyId}`
    fetch(url)
      .then((r) => (r.ok ? r.json() : []))
      .then((eps: EpisodeGrade[]) => { if (active) setEpisodes(eps) })
      .catch(() => {})
    return () => { active = false }
  }, [activePolicyId, history.length, status?.data_mode, staticMode, dataMode])

  const activeEp = episodes.find((e) => e.persona_id === selectedPersona) ?? episodes[0]
  const isRunning = status?.status === 'running'
  const activeDataMode = status?.data_mode ?? dataMode
  const activeGuardrailStats = history.find((h) => h.policy === activePolicyId)?.guardrails ?? []

  const handleStart = async (runDataMode: DataMode = dataMode) => {
    setDataMode(runDataMode)
    if (staticMode) {
      const res = await fetch(`/saved/${runDataMode}/status.json`)
      if (!res.ok) return
      const full: StatusResponse = await res.json()
      const steps = full.history ?? []
      setStatus({
        status: 'running',
        data_mode: runDataMode,
        phase: `[${runDataMode}] Starting...`,
        history: [],
        held_out_summary: null,
        error: null,
        logs: [],
      })
      steps.forEach((_, idx) => {
        window.setTimeout(() => {
          const isLast = idx === steps.length - 1
          setStatus({
            status: isLast ? 'done' : 'running',
            data_mode: runDataMode,
            phase: isLast ? 'Completed' : `[${runDataMode}] Running ${steps[idx].policy}...`,
            history: steps.slice(0, idx + 1),
            held_out_summary: isLast ? full.held_out_summary : null,
            error: null,
            logs: full.logs.slice(0, isLast ? full.logs.length : (idx + 1) * 2),
          })
        }, (idx + 1) * 220)
      })
      return
    }
    const res = await fetch(`/api/start?data_mode=${runDataMode}`, { method: 'POST' })
    if (res.ok) setStatus(await res.json())
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>On-Policy vs. Off-Policy Claim-Form Simulator &amp; Guardrails</h1>
          <p className="subtitle">
            12 SafeTrip personas · 34-field schema · 7 Guardrails · Live Sim (On-Policy) vs Frozen pi_1 Logs (Off-Policy)
          </p>
        </div>
        <div className="actions">
          <div className="mode-group">
            {(['onpolicy', 'offpolicy'] as DataMode[]).map((dm) => (
              <button
                key={dm}
                className={`mode-btn ${dataMode === dm ? (dm === 'offpolicy' ? 'active-warn' : 'active') : ''}`}
                onClick={() => setDataMode(dm)}
                disabled={isRunning}
              >
                {dm === 'onpolicy' ? 'On-Policy (Live)' : 'Off-Policy (Frozen pi_1)'}
              </button>
            ))}
          </div>
          <span className={`badge ${status?.status ?? 'idle'}`}>
            {isRunning ? status?.phase : (status?.status ?? 'idle').toUpperCase()}
          </span>
          <button className="btn" onClick={() => handleStart(dataMode)} disabled={isRunning}>
            {isRunning ? 'Running...' : '▶ Run Hillclimb'}
          </button>
        </div>
      </header>

      <nav className="tab-bar" aria-label="Views">
        <button
          className={`tab-btn ${activeTab === 'simulator' ? 'active' : ''}`}
          onClick={() => setActiveTab('simulator')}
        >
          Simulator &amp; Guardrails
        </button>
        <button
          className={`tab-btn ${activeTab === 'state_machine' ? 'active' : ''}`}
          onClick={() => setActiveTab('state_machine')}
        >
          Policy State Machine Graph
        </button>
      </nav>

      {activeTab === 'state_machine' ? (
        <StateMachineGraph
          activePolicy={activePolicyId ?? selectedPolicy}
          onSelectPolicy={setSelectedPolicy}
          dataMode={activeDataMode}
        />
      ) : (
        <>
      <section className="kpi-grid">
        <div className="kpi">
          <div className="kpi-label">Rollout Mode</div>
          <div className="kpi-value" style={{ fontSize: 19, color: activeDataMode === 'offpolicy' ? '#fcd34d' : '#6ee7b7' }}>
            {activeDataMode === 'offpolicy' ? 'OFF-POLICY' : 'ON-POLICY'}
          </div>
          <div className="kpi-sub">
            {activeDataMode === 'offpolicy' ? 'Frozen pi_1 logs' : 'Live ClaimantPersonaUser'}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Final Policy Mean F1</div>
          <div className="kpi-value">{fmtPct(latest?.mean_f1)}</div>
          <div className="kpi-sub pos">{latest ? `${latest.policy} · ${latest.avg_turns} avg turns` : '—'}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Guardrails Pass Rate</div>
          <div className="kpi-value" style={{ color: '#38bdf8' }}>{fmtPct(latest?.guardrail_rate)}</div>
          <div className="kpi-sub">{latest ? `Exact Match: ${fmtPct(latest.exact_match)}` : '7 deterministic checks'}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Locked Held-Out (12 Unseen)</div>
          <div className="kpi-value" style={{ color: '#c4b5fd' }}>
            {fmtPct(status?.held_out_summary?.mean_f1)}
          </div>
          <div className="kpi-sub">
            {status?.held_out_summary
              ? `Winner: ${status.held_out_summary.policy} · Guardrails: ${fmtPct(status.held_out_summary.guardrail_rate)}`
              : 'Totals only · runs once on winner'}
          </div>
        </div>
      </section>

      {activeGuardrailStats.length > 0 && (
        <section className="card">
          <div className="card-title">
            <span>Deterministic Guardrails — {activePolicyId} (Live Across All 12 Personas)</span>
            <span style={{ fontSize: 11, fontWeight: 400 }}>Green = 100% Pass · Amber = Partial · Red = Failing</span>
          </div>
          <div className="guardrail-grid">
            {activeGuardrailStats.map((g) => {
              const cls = g.rate === 1 ? 'gr-pass' : g.rate >= 0.75 ? 'gr-warn' : 'gr-fail'
              return (
                <div key={g.id} className={`gr-card ${cls}`}>
                  <div className="gr-top">
                    <span className="gr-name">{g.label}</span>
                    <span className={`pill ${g.rate === 1 ? 'pill-green' : g.rate >= 0.75 ? 'pill-amber' : 'pill-red'}`}>
                      {g.passed}/{g.total} ({Math.round(g.rate * 100)}%)
                    </span>
                  </div>
                  <div className="gr-bar">
                    <div className="gr-bar-fill" style={{ width: `${Math.round(g.rate * 100)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <section className="two-col">
        <div className="card">
          <div className="card-title">
            <span>Hillclimb Curve ({activeDataMode === 'offpolicy' ? 'OFF-POLICY FROZEN' : 'ON-POLICY LIVE'})</span>
            <span style={{ fontSize: 11, fontWeight: 400 }}>Green = F1 · Cyan = Guardrails · Amber = Exact</span>
          </div>
          <PolicyChart history={history} selectedPolicy={activePolicyId} onSelect={setSelectedPolicy} />
        </div>

        <div className="card">
          <div className="card-title">
            <span>Simulated Transcript &amp; Guardrail Verdict — {activePolicyId ?? '—'}</span>
            {episodes.length > 0 && (
              <select className="select" value={activeEp?.persona_id ?? ''} onChange={(e) => setSelectedPersona(e.target.value)}>
                {episodes.map((e) => (
                  <option key={e.persona_id} value={e.persona_id}>
                    {e.persona_id} (age {e.age}, F1 {fmtPct(e.f1)})
                  </option>
                ))}
              </select>
            )}
          </div>
          {activeEp ? (
            <div className="chat">
              {activeEp.guardrails && (
                <div className="ep-gr-strip">
                  {activeEp.guardrails.map((g) => (
                    <span key={g.id} title={g.detail} className={`pill ${g.passed ? 'pill-green' : 'pill-red'}`}>
                      {g.passed ? '✓' : '✗'} {g.label.split('(')[0].trim()}
                    </span>
                  ))}
                </div>
              )}
              <div className="msg user">
                <div className="msg-role">TURN 0 · PERSONA ({activeEp.persona_id}, age {activeEp.age}) — Opening</div>
                <div>{activeEp.opening}</div>
              </div>
              {activeEp.turns_log.map((t, i) =>
                t.kind === 'approve' ? (
                  <div className={`msg ${t.source === 'offpolicy_miss' ? 'miss' : 'approve'}`} key={i}>
                    <div className="msg-role">
                      TURN {i + 1} · GUARDRAIL: UserIO.approve()
                      {t.source === 'offpolicy_miss' && <span className="pill pill-red" style={{ marginLeft: 8 }}>OFF-POLICY MISS</span>}
                    </div>
                    <div>
                      {t.source === 'offpolicy_miss'
                        ? t.miss_reason
                        : `Requested human approval to submit ${t.field_count} fields → Confirmed by claimant.`}
                    </div>
                  </div>
                ) : (
                  <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="msg agent">
                      <div className="msg-role">
                        TURN {i + 1} · AGENT ({activePolicyId}) · UserIO.ask({t.requested?.length ? `${t.requested.length} fields` : 'age'})
                      </div>
                      <div>{t.question}</div>
                      {t.requested && t.requested.length > 0 && (
                        <div className="kv" style={{ color: '#8fa1bc' }}>
                          requested: [{t.requested.join(', ')}]
                        </div>
                      )}
                    </div>
                    <div className={`msg ${t.source === 'offpolicy_miss' ? 'miss' : 'user'}`}>
                      <div className="msg-role">
                        TURN {i + 1} · {t.source === 'frozen_log' ? 'FROZEN pi_1 LOG REPLY' : t.source === 'offpolicy_miss' ? 'OFF-POLICY MISS (NO LOGGED REPLY)' : 'PERSONA REPLY'}
                      </div>
                      {t.miss_reason && <div style={{ color: '#fda4af', fontSize: 12, marginBottom: 4 }}>{t.miss_reason}</div>}
                      <div className="kv">{JSON.stringify(t.reply, null, 2)}</div>
                    </div>
                  </div>
                )
              )}
              <div className="msg" style={{ background: '#0b0f17' }}>
                <div className="msg-role">DETERMINISTIC GUARDRAIL &amp; F1 VERDICT ({activeEp.persona_id})</div>
                <div className="kv">
                  F1: {fmtPct(activeEp.f1)} · Exact: {activeEp.exact_match ? 'YES' : 'NO'} · Guardrails: {fmtPct(activeEp.guardrail_score)} · Turns: {activeEp.turns}
                </div>
                {(activeEp.hallucinated_fields?.length ?? 0) > 0 && (
                  <div className="kv" style={{ color: '#fda4af' }}>
                    Mismatched/Hallucinated: {JSON.stringify(activeEp.hallucinated_fields)}
                  </div>
                )}
                {(activeEp.missing_fields?.length ?? 0) > 0 && (
                  <div className="kv" style={{ color: '#fcd34d' }}>
                    Missing ({activeEp.missing_fields!.length}): {activeEp.missing_fields!.join(', ')}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div style={{ color: '#64748b', fontSize: 13 }}>Click "▶ Run Hillclimb" to inspect live multi-turn rollouts &amp; guardrails.</div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <span>2-LLM Live Conversation (Agent LLM ↔ Claimant LLM) &amp; Recorded Replay</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <select
              className="select"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={llmStatus?.status === 'running'}
            >
              {(llmStatus?.models ?? [
                { id: 'accounts/fireworks/routers/kimi-k3-fast', label: 'Fireworks · Kimi K3 Fast (Recommended)' },
              ]).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <select
              className="select"
              value={selectedRecFile}
              onChange={(e) => setSelectedRecFile(e.target.value)}
            >
              {(llmStatus?.recordings ?? []).length === 0 ? (
                <option value="">No recorded 2-LLM replays yet</option>
              ) : (
                llmStatus!.recordings.map((r) => (
                  <option key={r.file} value={r.file}>
                    {r.recorded_at} · {r.persona_id} · {(r.model ?? '').split('/').pop()} (F1 {fmtPct(r.f1)})
                  </option>
                ))
              )}
            </select>
            <button
              className="btn"
              style={{ padding: '6px 12px', fontSize: 12, background: '#7c3aed' }}
              onClick={handleRun2LLM}
              disabled={llmStatus?.status === 'running'}
            >
              {llmStatus?.status === 'running' ? llmStatus.phase : `▶ Record 2-LLM Live (${selectedPersona})`}
            </button>
          </div>
        </div>

        {llmStatus?.error && (
          <div className="msg miss" style={{ marginBottom: 10 }}>
            <div className="msg-role">2-LLM ERROR</div>
            <div className="kv">{llmStatus.error}</div>
          </div>
        )}

        {replayEp ? (
          <div className="chat" style={{ maxHeight: 440 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 4 }}>
              <span className="pill pill-purple">RECORDED REPLAY: {replayEp.recording_file}</span>
              <span className="pill pill-green">F1 {fmtPct(replayEp.f1)}</span>
              <span className="pill pill-amber">Guardrails {fmtPct(replayEp.guardrail_score)}</span>
              <span className="mono" style={{ fontSize: 11, color: '#8fa1bc' }}>
                model: {replayEp.model} · {replayEp.turns} turns · {replayEp.elapsed_sec}s
              </span>
            </div>
            {replayEp.guardrails && (
              <div className="ep-gr-strip">
                {replayEp.guardrails.map((g) => (
                  <span key={g.id} title={g.detail} className={`pill ${g.passed ? 'pill-green' : 'pill-red'}`}>
                    {g.passed ? '✓' : '✗'} {g.label.split('(')[0].trim()}
                  </span>
                ))}
              </div>
            )}
            <div className="msg user">
              <div className="msg-role">TURN 0 · CLAIMANT ({replayEp.persona_id}, age {replayEp.age})</div>
              <div>{replayEp.opening}</div>
            </div>
            {replayEp.turns_log.map((t, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className={`msg ${t.kind === 'approve' ? 'approve' : 'agent'}`}>
                  <div className="msg-role">
                    TURN {i + 1} · AGENT LLM ({replayEp.model})
                    {t.kind === 'approve' && <span className="pill pill-amber" style={{ marginLeft: 8 }}>APPROVAL GATE</span>}
                    {typeof t.guardrail_issues_remaining === 'number' && (
                      <span className="mono" style={{ marginLeft: 8, color: '#8fa1bc' }}>
                        issues left: {t.guardrail_issues_remaining}
                      </span>
                    )}
                  </div>
                  <div>{t.agent_message ?? t.question}</div>
                </div>
                <div className="msg user">
                  <div className="msg-role">TURN {i + 1} · SIMULATED CLAIMANT LLM</div>
                  <div>{t.user_reply ?? t.reply?.user_text}</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ color: '#8fa1bc', fontSize: 13 }}>
            Click <strong>▶ Record 2-LLM Live</strong> to run a real natural-language conversation between Agent LLM and Simulated Claimant LLM (saved automatically to <code>runs/llm_*.json</code> for instant replay).
          </div>
        )}
      </section>

      {history.length > 0 && (
        <section className="card">
          <div className="card-title">Hillclimb Ledger (Click Any Policy pi_0 → pi_4 to Inspect Its Guardrails &amp; Traces)</div>
          <table className="table">
            <thead>
              <tr>
                <th>Policy</th>
                <th>Harness Change</th>
                <th>Status</th>
                <th>Mean F1</th>
                <th>Guardrails</th>
                <th>Exact</th>
                <th>Misses</th>
                <th>Avg Turns</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.policy} className={`clickable ${activePolicyId === h.policy ? 'selected' : ''}`} onClick={() => setSelectedPolicy(h.policy)}>
                  <td className="mono">{h.policy}</td>
                  <td>{h.name}</td>
                  <td>
                    <span className={`pill ${h.accepted ? 'pill-green' : 'pill-amber'}`}>
                      {h.accepted ? 'ACCEPTED' : 'STALLED'}
                    </span>
                  </td>
                  <td className="mono" style={{ color: '#6ee7b7' }}>{fmtPct(h.mean_f1)}</td>
                  <td className="mono" style={{ color: '#38bdf8' }}>{fmtPct(h.guardrail_rate)}</td>
                  <td className="mono">{fmtPct(h.exact_match)}</td>
                  <td className="mono">{h.offpolicy_misses ?? 0}</td>
                  <td className="mono">{h.avg_turns}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {episodes.length > 0 && (
        <section className="card">
          <div className="card-title">All 12 Persona Rollout Traces — {activePolicyId} (Click Any Row to Inspect Above)</div>
          <table className="table">
            <thead>
              <tr>
                <th>Persona</th>
                <th>Age</th>
                <th>Turns</th>
                <th>Field F1</th>
                <th>Exact</th>
                <th>Guardrails</th>
                <th>Minor</th>
                <th>Email</th>
                <th>Dates</th>
                <th>Phones</th>
                <th>Approve</th>
              </tr>
            </thead>
            <tbody>
              {episodes.map((e) => (
                <tr
                  key={e.persona_id}
                  className={`clickable ${activeEp?.persona_id === e.persona_id ? 'selected' : ''}`}
                  onClick={() => setSelectedPersona(e.persona_id)}
                >
                  <td className="mono">{e.persona_id}</td>
                  <td className="mono">{e.age}</td>
                  <td className="mono">{e.turns}</td>
                  <td className="mono" style={{ color: e.exact_match ? '#6ee7b7' : '#fcd34d' }}>{fmtPct(e.f1)}</td>
                  <td><span className={`pill ${e.exact_match ? 'pill-green' : 'pill-red'}`}>{e.exact_match ? 'EXACT' : 'DIFF'}</span></td>
                  <td className="mono" style={{ color: '#38bdf8' }}>{fmtPct(e.guardrail_score)}</td>
                  <td className="mono">{e.guardian_rule_ok ? '✓' : '✗'}</td>
                  <td className="mono">{e.email_valid ? '✓' : '✗'}</td>
                  <td className="mono">{e.dates_valid ? '✓' : '✗'}</td>
                  <td className="mono">{e.phones_cc_valid && (e.guardian_phones_cc_valid ?? true) ? '✓' : '✗'}</td>
                  <td className="mono">{e.approved ? '✓' : '✗'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
        </>
      )}
    </div>
  )
}
