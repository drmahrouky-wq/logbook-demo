import assert from 'node:assert/strict';
import { config } from '../src/config/env.ts';
import { hashPassword, verifyPassword } from '../src/utils/crypto.ts';
import {
  applyTicketPolicy,
  REDACTED_TICKET_TEXT,
  serializeOperation
} from '../src/utils/redaction.ts';

Deno.test('Default institutional ticket policy permits visibility across any network', () => {
  assert.equal(config.redactHospitalTickets, false);
  assert.equal(config.trustProxyHops >= 0, true);
});

Deno.test('Ticket visibility policy masks only when REDACT_HOSPITAL_TICKETS is enabled', () => {
  const visible = applyTicketPolicy('KSL-OR4-26-10412', false);
  assert.equal(visible.hospital_ticket_number, 'KSL-OR4-26-10412');
  assert.equal(visible.ticket_redacted, false);

  const redacted = applyTicketPolicy('KSL-OR4-26-10412', true);
  assert.equal(redacted.hospital_ticket_number, REDACTED_TICKET_TEXT);
  assert.equal(redacted.ticket_redacted, true);

  const mockRow = {
    id: '00000000-0000-0000-0000-000000000001',
    case_code: 'KSL-2026-0001',
    trainee_id: '00000000-0000-0000-0000-000000000002',
    consultant_id: '00000000-0000-0000-0000-000000000003',
    specialty_id: 'vascular_surgery',
    specialty_name: 'Vascular and Endovascular Surgery',
    procedure_id: 'fem_pop_bypass',
    procedure_name: 'Femoropopliteal Bypass',
    procedure_category: 'Open Lower Extremity',
    template_id: 'open_vascular',
    procedure_date: '2026-12-01',
    hospital_ticket_number: 'KSL-OR4-26-10412',
    status: 'pending' as const,
    approval_mode: null,
    submitted_snapshot: { competency_levels: [], steps: [], complications: [] },
    evaluated_snapshot: null,
    trainee_notes: '',
    consultant_feedback: '',
    approved_at: null,
    approved_by: null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z'
  };

  const serializedVisible = serializeOperation(mockRow, false);
  assert.equal(serializedVisible.hospital_ticket_number, 'KSL-OR4-26-10412');
  assert.equal(serializedVisible.ticket_redacted, false);

  const serializedRedacted = serializeOperation(mockRow, true);
  assert.equal(serializedRedacted.hospital_ticket_number, '[REDACTED - POLICY MASKED]');
  assert.equal(serializedRedacted.ticket_redacted, true);
  assert.equal(serializedRedacted.case_code, 'KSL-2026-0001');
});

Deno.test('scrypt password hashing & verification works reliably', () => {
  const hash1 = hashPassword('Kasralainy2026!');
  const hash2 = hashPassword('Kasralainy2026!');

  assert.notEqual(hash1, hash2);
  assert.equal(verifyPassword('Kasralainy2026!', hash1), true);
  assert.equal(verifyPassword('Kasralainy2026!', hash2), true);
  assert.equal(verifyPassword('WrongPassword', hash1), false);
  assert.equal(verifyPassword('Kasralainy2026!', 'invalid-hash'), false);
});

Deno.test('Specialty JSON packs satisfy cross-reference integrity', () => {
  const packFiles = ['vascular_surgery.json', 'pediatric_surgery.json'];
  for (const file of packFiles) {
    const raw = Deno.readTextFileSync(new URL(`../../packs/${file}`, import.meta.url));
    const pack = JSON.parse(raw);

    assert.equal(typeof pack.specialty_id, 'string');
    assert.equal(typeof pack.specialty_name, 'string');
    assert.equal(pack.competency_levels.length, 4);

    for (const proc of pack.procedures) {
      const tpl = pack.templates[proc.template];
      assert.notEqual(tpl, undefined, `Missing template ${proc.template} in ${file}`);
      const stepIds = new Set(tpl.steps.map((s: { id: number }) => s.id));
      for (const activeId of proc.active_steps) {
        assert.equal(
          stepIds.has(activeId),
          true,
          `Missing active step ${activeId} in template ${proc.template} (${file})`
        );
      }
    }
  }
});
