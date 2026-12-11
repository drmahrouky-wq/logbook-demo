import PDFDocument from 'pdfkit';

export interface TraineeAuditSummary {
  full_name: string;
  employee_code: string | null;
  training_level: string | null;
  total_cases: number;
  verified_cases: number;
  pending_cases: number;
  step_counts: Record<string, number>;
  independent_pct: number;
  cbd_count: number;
  avg_entrustability: number | null;
  exam_eligible: boolean;
}

export interface ProcedureVolumeSummary {
  procedure_id: string;
  procedure_name: string;
  category: string;
  total: number;
  verified: number;
}

export interface AuditReportPayload {
  specialtyName: string;
  generatedAt: string;
  ticketPolicyMode: 'visible' | 'redacted';
  totalOperations: number;
  verifiedOperations: number;
  independentStepPct: number;
  trainees: TraineeAuditSummary[];
  procedures: ProcedureVolumeSummary[];
}

export function buildAuditPdfBuffer(data: AuditReportPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 42,
      info: {
        Title: `Kasralainy Exam Eligibility & Competency Audit - ${data.specialtyName}`,
        Author: 'Kasralainy Faculty of Medicine, Cairo University'
      }
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header banner
    doc
      .rect(42, 42, doc.page.width - 84, 68)
      .fill('#0F172A');

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('KASRALAINY FACULTY OF MEDICINE — CAIRO UNIVERSITY', 56, 54);

    doc
      .fillColor('#5EEAD4')
      .font('Helvetica')
      .fontSize(10.5)
      .text(`Surgical Competency & Exam Eligibility Audit Report — ${data.specialtyName}`, 56, 74);

    doc
      .fillColor('#CBD5E1')
      .fontSize(8.5)
      .text(
        `Generated: ${data.generatedAt.slice(0, 19).replace('T', ' ')} UTC  |  Ticket Policy: ${
          data.ticketPolicyMode === 'visible'
            ? 'Institutional Clinical Visibility (All Networks)'
            : 'Policy Redacted (REDACT_HOSPITAL_TICKETS=true)'
        }`,
        56,
        90
      );

    let y = 128;

    // Department KPI Summary row
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11).text('Departmental KPI Summary', 42, y);
    y += 18;

    const kpis = [
      { label: 'Total Operations Logged', value: String(data.totalOperations) },
      { label: 'Consultant-Verified Cases', value: String(data.verifiedOperations) },
      { label: 'Independent (I) Step Attainment', value: `${data.independentStepPct}%` },
      { label: 'Active Cohort Trainees', value: String(data.trainees.length) }
    ];

    const boxWidth = (doc.page.width - 84 - 24) / 4;
    kpis.forEach((kpi, idx) => {
      const bx = 42 + idx * (boxWidth + 8);
      doc.roundedRect(bx, y, boxWidth, 44, 4).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.fillColor('#0F766E').font('Helvetica-Bold').fontSize(14).text(kpi.value, bx + 10, y + 8);
      doc.fillColor('#475569').font('Helvetica').fontSize(7.5).text(kpi.label, bx + 10, y + 27, {
        width: boxWidth - 16
      });
    });

    y += 62;

    // Cohort Trainee Exam Eligibility Table
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Cohort Trainee Competency & Exam Eligibility Matrix', 42, y);
    y += 16;

    const cols = [
      { label: 'Trainee', x: 42, w: 145 },
      { label: 'Cases (Ver/Tot)', x: 187, w: 72 },
      { label: 'O / A / S / I Steps', x: 259, w: 98 },
      { label: 'Indep. %', x: 357, w: 50 },
      { label: 'CBD Avg', x: 407, w: 58 },
      { label: 'Eligibility', x: 465, w: 88 }
    ];

    doc.rect(42, y, doc.page.width - 84, 20).fill('#0F766E');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
    cols.forEach((col) => {
      doc.text(col.label, col.x + 4, y + 6, { width: col.w - 6 });
    });
    y += 20;

    data.trainees.forEach((t, idx) => {
      if (y > doc.page.height - 90) {
        doc.addPage();
        y = 48;
      }
      const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      doc.rect(42, y, doc.page.width - 84, 24).fillAndStroke(bg, '#E2E8F0');
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8).text(t.full_name, 46, y + 4, { width: 138 });
      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(7)
        .text(t.training_level || t.employee_code || '', 46, y + 14, { width: 138 });

      doc
        .fillColor('#0F172A')
        .fontSize(8)
        .text(`${t.verified_cases} / ${t.total_cases}`, 191, y + 8, { width: 66 });

      const o = t.step_counts.O || 0;
      const a = t.step_counts.A || 0;
      const s = t.step_counts.S || 0;
      const i = t.step_counts.I || 0;
      doc.text(`${o} / ${a} / ${s} / ${i}`, 263, y + 8, { width: 90 });
      doc.text(`${t.independent_pct}%`, 361, y + 8, { width: 44 });
      doc.text(
        t.avg_entrustability !== null ? `${t.avg_entrustability.toFixed(1)}/3 (${t.cbd_count})` : '—',
        411,
        y + 8,
        { width: 52 }
      );
      doc
        .fillColor(t.exam_eligible ? '#047857' : '#B45309')
        .font('Helvetica-Bold')
        .text(t.exam_eligible ? 'ELIGIBLE' : 'IN PROGRESS', 469, y + 8, { width: 80 });

      y += 24;
    });

    y += 20;
    if (y > doc.page.height - 120) {
      doc.addPage();
      y = 48;
    }

    // Procedure Volume Summary
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11).text('Procedure Volume Distribution', 42, y);
    y += 16;

    doc.rect(42, y, doc.page.width - 84, 18).fill('#1E293B');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
    doc.text('Procedure', 46, y + 5, { width: 220 });
    doc.text('Category', 270, y + 5, { width: 150 });
    doc.text('Verified / Total', 430, y + 5, { width: 110 });
    y += 18;

    data.procedures.forEach((p, idx) => {
      if (y > doc.page.height - 60) {
        doc.addPage();
        y = 48;
      }
      const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      doc.rect(42, y, doc.page.width - 84, 20).fillAndStroke(bg, '#E2E8F0');
      doc.fillColor('#0F172A').font('Helvetica').fontSize(8).text(p.procedure_name, 46, y + 6, { width: 220 });
      doc.fillColor('#475569').text(p.category, 270, y + 6, { width: 150 });
      doc.fillColor('#0F172A').text(`${p.verified} / ${p.total}`, 430, y + 6, { width: 110 });
      y += 20;
    });

    // Footer compliance note
    doc
      .fillColor('#64748B')
      .font('Helvetica')
      .fontSize(7.5)
      .text(
        'Self-hosted on Cairo University / Institutional infrastructure. Data handling governed by Egyptian Law 151/2020.',
        42,
        doc.page.height - 36,
        { align: 'center', width: doc.page.width - 84 }
      );

    doc.end();
  });
}
