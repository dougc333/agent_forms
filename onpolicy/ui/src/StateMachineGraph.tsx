import { useState } from 'react'

type DataMode = 'onpolicy' | 'offpolicy'

interface Props {
  activePolicy: string
  onSelectPolicy: (policy: string) => void
  dataMode: DataMode
}

const POLICY_LEVEL: Record<string, number> = {
  pi_0: 0,
  pi_1: 1,
  pi_2: 2,
  pi_3: 3,
  pi_4: 4,
}

const POLICY_META: Record<string, { label: string; f1On: string; f1Off: string; desc: string }> = {
  pi_0: { label: 'pi_0 · 1-Shot', f1On: '6.7%', f1Off: '6.7%', desc: 'Extracts only what the claimant volunteered in Turn 0, then submits.' },
  pi_1: { label: 'pi_1 · Follow-Ups', f1On: '81.9%', f1Off: '81.9%', desc: 'Asks follow-up questions for missing claimant (10) & supplier (13) fields.' },
  pi_2: { label: 'pi_2 · Minor Branch', f1On: '87.8%', f1Off: '81.9% (stall)', desc: 'Asks claimant age; if < 18, branches to collect all 11 legal guardian fields.' },
  pi_3: { label: 'pi_3 · Validate + Approve', f1On: '98.7%', f1Off: '81.9% (stall)', desc: 'Runs email, date-order, and +CC phone validators → repair turn → UserIO.approve().' },
  pi_4: { label: 'pi_4 · Guardian +CC', f1On: '99.6% (100% held-out)', f1Off: '81.9% (stall)', desc: 'Adds guardian phone +CC validation so minor claims pass every guardrail.' },
}

interface NodeInfo {
  id: string
  title: string
  minPolicy: number
  offPolicyMiss: boolean
  detail: string
}

const NODE_DETAILS: Record<string, NodeInfo> = {
  opening: {
    id: 'opening',
    title: 'Turn 0 · Opening Message & ExtractOpening',
    minPolicy: 0,
    offPolicyMiss: false,
    detail: 'Parses policy number (ST-XXXXXX) and email if volunteered in the opening message. pi_0 stops immediately after this step.',
  },
  collect: {
    id: 'collect',
    title: 'Collect Claimant (10) & Supplier (13) Fields',
    minPolicy: 1,
    offPolicyMiss: false,
    detail: 'Asks UserIO.ask() for any missing claimants_information and travel_supplier_provider_information fields. Frozen pi_1 logs record these replies.',
  },
  age: {
    id: 'age',
    title: 'Check Claimant Age (age < 18?)',
    minPolicy: 2,
    offPolicyMiss: true,
    detail: 'Asks whether the claimant is under 18. Frozen pi_1 logs never asked age → OFF-POLICY MISS in off-policy mode.',
  },
  guardian: {
    id: 'guardian',
    title: 'Minor Branch · Legal Guardian (11 Fields)',
    minPolicy: 2,
    offPolicyMiss: true,
    detail: 'Triggered only when age < 18. Collects guardian name, address, relationship, phones, email, and signature.',
  },
  validate: {
    id: 'validate',
    title: 'Deterministic Validators',
    minPolicy: 3,
    offPolicyMiss: false,
    detail: 'Checks email regex, return_date > departure_date, claimant & supplier +CC phones (pi_3), and guardian +CC phones (pi_4).',
  },
  repair: {
    id: 'repair',
    title: 'Targeted Repair Turn',
    minPolicy: 3,
    offPolicyMiss: true,
    detail: 'When any validator fails, asks the claimant to fix only the invalid fields. Absent from frozen pi_1 logs → OFF-POLICY MISS.',
  },
  approve: {
    id: 'approve',
    title: 'Human Approval Gate · UserIO.approve()',
    minPolicy: 3,
    offPolicyMiss: true,
    detail: 'Presents the completed structured claim JSON for explicit user confirmation before submission. Absent from frozen pi_1 logs → OFF-POLICY MISS.',
  },
  submit: {
    id: 'submit',
    title: 'Submit & Grade Structured Claim JSON',
    minPolicy: 0,
    offPolicyMiss: false,
    detail: 'Grades the final 23- or 34-field claim JSON against hidden persona ground truth (F1, Exact Match, and 7 Guardrails).',
  },
}

export default function StateMachineGraph({ activePolicy, onSelectPolicy, dataMode }: Props) {
  const [focusedNode, setFocusedNode] = useState<string>('age')
  const level = POLICY_LEVEL[activePolicy] ?? 4
  const isOff = dataMode === 'offpolicy'
  const meta = POLICY_META[activePolicy] ?? POLICY_META.pi_4

  const nodeStyle = (minPolicy: number, offMiss = false) => {
    const enabled = level >= minPolicy
    if (!enabled) {
      return { fill: '#0e1523', stroke: '#25324a', text: '#64748b', badgeBg: '#1e293b', badgeText: '#64748b', dash: '5 4' }
    }
    if (isOff && offMiss) {
      return { fill: '#2a1219', stroke: '#f43f5e', text: '#fda4af', badgeBg: 'rgba(244,63,94,0.22)', badgeText: '#fda4af', dash: undefined }
    }
    return { fill: '#10241d', stroke: '#10b981', text: '#e5edf7', badgeBg: 'rgba(16,185,129,0.2)', badgeText: '#6ee7b7', dash: undefined }
  }

  const edgeStroke = (minPolicy: number, offMiss = false) => {
    if (level < minPolicy) return '#25324a'
    if (isOff && offMiss) return '#f43f5e'
    return '#10b981'
  }

  const info = NODE_DETAILS[focusedNode] ?? NODE_DETAILS.age

  return (
    <section className="card">
      <div className="card-title">
        <span>Dialogue Policy State Machine &amp; Branching Graph</span>
        <div className="mode-group">
          {(['pi_0', 'pi_1', 'pi_2', 'pi_3', 'pi_4'] as const).map((p) => (
            <button
              key={p}
              className={`mode-btn ${activePolicy === p ? 'active' : ''}`}
              onClick={() => onSelectPolicy(p)}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="sm-banner">
        <div>
          <strong className="mono">{meta.label}</strong>
          <span className="sm-desc"> — {meta.desc}</span>
        </div>
        <div className="sm-metrics">
          <span className="pill pill-green">On-Policy F1: {meta.f1On}</span>
          <span className={`pill ${level >= 2 ? 'pill-red' : 'pill-amber'}`}>Off-Policy F1: {meta.f1Off}</span>
        </div>
      </div>

      <div className="sm-canvas">
        <svg viewBox="0 0 980 620" className="sm-svg" role="img" aria-label="Claim form policy state machine graph">
          <defs>
            <marker id="arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981" />
            </marker>
            <marker id="arrow-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#f43f5e" />
            </marker>
            <marker id="arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155" />
            </marker>
            <marker id="arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
            </marker>
          </defs>

          {/* --- EDGES --- */}
          {/* (1) Opening -> (2) Collect */}
          <line
            x1="310" y1="84" x2="310" y2="128"
            stroke={edgeStroke(1)} strokeWidth="2.2"
            markerEnd={level >= 1 ? 'url(#arrow-green)' : 'url(#arrow-muted)'}
          />
          {/* pi_0 early exit */}
          <path
            d="M 150 54 L 44 54 L 44 574 L 150 574"
            fill="none"
            stroke={level === 0 ? '#f59e0b' : '#25324a'}
            strokeWidth={level === 0 ? 2.4 : 1.3}
            strokeDasharray="5 4"
            markerEnd={level === 0 ? 'url(#arrow-amber)' : 'url(#arrow-muted)'}
          />
          <text x="54" y="316" fill={level === 0 ? '#fcd34d' : '#64748b'} fontSize="11" fontFamily="monospace" transform="rotate(-90 54 316)">
            pi_0 stops here (6.7% F1)
          </text>

          {/* (2) Collect -> (3) Age */}
          <line
            x1="310" y1="194" x2="310" y2="238"
            stroke={edgeStroke(2, true)} strokeWidth="2.2"
            markerEnd={level < 2 ? 'url(#arrow-muted)' : isOff ? 'url(#arrow-red)' : 'url(#arrow-green)'}
          />
          {/* pi_1 early exit */}
          <path
            d="M 150 162 L 90 162 L 90 562 L 150 562"
            fill="none"
            stroke={level === 1 ? '#f59e0b' : '#25324a'}
            strokeWidth={level === 1 ? 2.4 : 1.3}
            strokeDasharray="5 4"
            markerEnd={level === 1 ? 'url(#arrow-amber)' : 'url(#arrow-muted)'}
          />
          <text x="100" y="388" fill={level === 1 ? '#fcd34d' : '#64748b'} fontSize="11" fontFamily="monospace" transform="rotate(-90 100 388)">
            pi_1 stops here (81.9% F1)
          </text>

          {/* (3) Age -> Guardian branch (age < 18) */}
          <path
            d="M 470 272 L 602 272"
            fill="none" stroke={edgeStroke(2, true)} strokeWidth="2.2"
            markerEnd={level < 2 ? 'url(#arrow-muted)' : isOff ? 'url(#arrow-red)' : 'url(#arrow-green)'}
          />
          <rect x="492" y="251" width="88" height="20" rx="6" fill="#0b0f17" stroke={edgeStroke(2, true)} strokeWidth="1" />
          <text x="536" y="265" textAnchor="middle" fill={level >= 2 ? (isOff ? '#fda4af' : '#6ee7b7') : '#64748b'} fontSize="11" fontFamily="monospace">
            age &lt; 18
          </text>

          {/* (3) Age -> (4) Validate (age >= 18) */}
          <line
            x1="310" y1="306" x2="310" y2="354"
            stroke={edgeStroke(3)} strokeWidth="2.2"
            markerEnd={level >= 3 ? 'url(#arrow-green)' : 'url(#arrow-muted)'}
          />
          <text x="322" y="335" fill={level >= 3 ? '#93c5fd' : '#64748b'} fontSize="11" fontFamily="monospace">
            age &gt;= 18
          </text>

          {/* Guardian -> (4) Validate */}
          <path
            d="M 760 306 L 760 340 L 472 372"
            fill="none" stroke={edgeStroke(3, true)} strokeWidth="2"
            markerEnd={level < 3 ? 'url(#arrow-muted)' : isOff ? 'url(#arrow-red)' : 'url(#arrow-green)'}
          />

          {/* (4) Validate -> Repair branch (any invalid) */}
          <path
            d="M 470 390 L 602 390"
            fill="none" stroke={edgeStroke(3, true)} strokeWidth="2.2"
            markerEnd={level < 3 ? 'url(#arrow-muted)' : isOff ? 'url(#arrow-red)' : 'url(#arrow-green)'}
          />
          <rect x="486" y="369" width="102" height="20" rx="6" fill="#0b0f17" stroke={edgeStroke(3, true)} strokeWidth="1" />
          <text x="537" y="383" textAnchor="middle" fill={level >= 3 ? (isOff ? '#fda4af' : '#fcd34d') : '#64748b'} fontSize="11" fontFamily="monospace">
            any invalid
          </text>

          {/* (4) Validate -> (5) Approve (all valid) */}
          <line
            x1="310" y1="426" x2="310" y2="466"
            stroke={edgeStroke(3, true)} strokeWidth="2.2"
            markerEnd={level < 3 ? 'url(#arrow-muted)' : isOff ? 'url(#arrow-red)' : 'url(#arrow-green)'}
          />
          <text x="322" y="451" fill={level >= 3 ? '#6ee7b7' : '#64748b'} fontSize="11" fontFamily="monospace">
            all valid
          </text>

          {/* Repair -> (5) Approve */}
          <path
            d="M 760 426 L 760 498 L 474 498"
            fill="none" stroke={edgeStroke(3, true)} strokeWidth="2"
            markerEnd={level < 3 ? 'url(#arrow-muted)' : isOff ? 'url(#arrow-red)' : 'url(#arrow-green)'}
          />

          {/* (5) Approve -> (6) Submit */}
          <line
            x1="310" y1="530" x2="310" y2="554"
            stroke={edgeStroke(3, true)} strokeWidth="2.2"
            markerEnd={level < 3 ? 'url(#arrow-muted)' : isOff ? 'url(#arrow-red)' : 'url(#arrow-green)'}
          />

          {/* --- NODES --- */}
          {[
            { id: 'opening', x: 150, y: 20, w: 320, h: 64, min: 0, miss: false, badge: 'pi_0+', title: '1. ExtractOpening (Turn 0)', sub: 'Regex extract policy # & email from opening' },
            { id: 'collect', x: 150, y: 130, w: 320, h: 64, min: 1, miss: false, badge: 'pi_1+', title: '2. Collect Claimant & Supplier', sub: 'Ask missing claimant (10) + supplier (13) fields' },
            { id: 'age', x: 150, y: 240, w: 320, h: 66, min: 2, miss: true, badge: 'pi_2+', title: '3. Check Claimant Age', sub: 'Branch condition: Is claimant under 18?' },
            { id: 'guardian', x: 605, y: 240, w: 315, h: 66, min: 2, miss: true, badge: 'pi_2+', title: '3b. Legal Guardian Branch', sub: 'Collect 11 legal_guardian_information fields' },
            { id: 'validate', x: 150, y: 356, w: 320, h: 70, min: 3, miss: false, badge: level >= 4 ? 'pi_3 / pi_4' : 'pi_3+', title: '4. Deterministic Validators', sub: level >= 4 ? 'Email, dates, +CC phones + guardian +CC (pi_4)' : 'Email, return > depart, claimant/supplier +CC' },
            { id: 'repair', x: 605, y: 356, w: 315, h: 70, min: 3, miss: true, badge: 'pi_3+', title: '4b. Targeted Repair Turn', sub: 'Ask user to fix only failing fields' },
            { id: 'approve', x: 150, y: 468, w: 320, h: 62, min: 3, miss: true, badge: 'pi_3+', title: '5. Human Approval Gate', sub: 'UserIO.approve(state) before submission' },
            { id: 'submit', x: 150, y: 556, w: 320, h: 52, min: 0, miss: false, badge: 'FINAL', title: '6. Submit & Grade Claim JSON', sub: 'Compute F1, Exact Match & 7 Guardrails' },
          ].map((n) => {
            const st = nodeStyle(n.min, n.miss)
            const selected = focusedNode === n.id
            return (
              <g
                key={n.id}
                onClick={() => setFocusedNode(n.id)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={n.x} y={n.y} width={n.w} height={n.h} rx="10"
                  fill={st.fill}
                  stroke={selected ? '#3b82f6' : st.stroke}
                  strokeWidth={selected ? 2.8 : 1.8}
                  strokeDasharray={st.dash}
                />
                <text x={n.x + 14} y={n.y + 24} fill={st.text} fontSize="13" fontWeight="700">
                  {n.title}
                </text>
                <text x={n.x + 14} y={n.y + 44} fill="#94a3b8" fontSize="11" fontFamily="monospace">
                  {n.sub}
                </text>
                <rect x={n.x + n.w - 84} y={n.y + 8} width="74" height="18" rx="9" fill={st.badgeBg} />
                <text x={n.x + n.w - 47} y={n.y + 20} textAnchor="middle" fill={st.badgeText} fontSize="10" fontWeight="700" fontFamily="monospace">
                  {isOff && n.miss && level >= n.min ? 'MISS' : n.badge}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="sm-inspector">
        <div className="sm-inspector-head">
          <strong>{info.title}</strong>
          <span className={`pill ${isOff && info.offPolicyMiss ? 'pill-red' : 'pill-green'}`}>
            {isOff && info.offPolicyMiss ? 'OFF-POLICY MISS (absent in frozen pi_1 logs)' : 'Available in current mode'}
          </span>
        </div>
        <p className="sm-inspector-body">{info.detail}</p>
      </div>
    </section>
  )
}
