import { config } from '../config/env';
import { packManager } from '../packs/packManager';
import { SpecialtyPack } from '../packs/schema';
import { hashPassword } from '../utils/crypto';
import { pool } from './pool';

interface SeedOperationSpec {
  caseCode: string;
  traineeEmail: string;
  consultantEmail: string;
  specialtyId: string;
  procedureId: string;
  daysAgo: number;
  ticketNumber: string;
  status: 'pending' | 'approved';
  approvalMode: 'as_submitted' | 'modified' | null;
  stepLevels: Record<number, string>;
  consultantOverrides?: Record<number, string>;
  complications: string[];
  traineeNotes: string;
  consultantFeedback: string;
}

function buildSnapshots(pack: SpecialtyPack, spec: SeedOperationSpec) {
  const proc = pack.procedures.find((p) => p.id === spec.procedureId);
  if (!proc) {
    throw new Error(`Procedure ${spec.procedureId} not found in pack ${pack.specialty_id}`);
  }
  const template = pack.templates[proc.template];
  const stepMap = new Map(template.steps.map((s) => [s.id, s.label]));

  const submittedSteps = proc.active_steps.map((stepId) => ({
    step_id: stepId,
    label: stepMap.get(stepId) || `Step ${stepId}`,
    level: spec.stepLevels[stepId] || 'O'
  }));

  const submitted_snapshot = {
    competency_levels: pack.competency_levels,
    steps: submittedSteps,
    complications: spec.complications
  };

  let evaluated_snapshot: Record<string, unknown> | null = null;
  if (spec.status === 'approved') {
    const overrides = spec.consultantOverrides || {};
    const evaluatedSteps = submittedSteps.map((s) => {
      const consultantLevel = overrides[s.step_id] || s.level;
      return {
        step_id: s.step_id,
        label: s.label,
        trainee_level: s.level,
        consultant_level: consultantLevel,
        overridden: consultantLevel !== s.level
      };
    });
    evaluated_snapshot = {
      competency_levels: pack.competency_levels,
      steps: evaluatedSteps,
      complications: spec.complications,
      evaluated_at: new Date().toISOString()
    };
  }

  return { proc, submitted_snapshot, evaluated_snapshot };
}

export async function runSeed(): Promise<void> {
  packManager.init();
  const passwordHash = hashPassword(config.demoUserPassword);

  const demoUsers = [
    {
      email: 'trainee@kasralainy.edu.eg',
      fullName: 'Dr. Ahmed El-Masry',
      role: 'trainee',
      specialtyId: 'vascular_surgery',
      trainingLevel: 'MD Year 2 Resident',
      employeeCode: 'KSL-TR-101'
    },
    {
      email: 'trainee2@kasralainy.edu.eg',
      fullName: 'Dr. Nourhan Hassan',
      role: 'trainee',
      specialtyId: 'vascular_surgery',
      trainingLevel: 'MD Year 3 Senior Resident',
      employeeCode: 'KSL-TR-102'
    },
    {
      email: 'consultant@kasralainy.edu.eg',
      fullName: 'Prof. Dr. Tarek Abdel-Fattah',
      role: 'consultant',
      specialtyId: 'vascular_surgery',
      trainingLevel: 'Consultant & Professor of Vascular Surgery',
      employeeCode: 'KSL-CON-201'
    },
    {
      email: 'chairman@kasralainy.edu.eg',
      fullName: 'Prof. Dr. Hisham El-Gammal',
      role: 'chairman',
      specialtyId: 'vascular_surgery',
      trainingLevel: 'Department Chairman & MD Program Director',
      employeeCode: 'KSL-CHR-001'
    },
    {
      email: 'peds.trainee@kasralainy.edu.eg',
      fullName: 'Dr. Youssef Mansour',
      role: 'trainee',
      specialtyId: 'pediatric_surgery',
      trainingLevel: 'MD Year 2 Resident',
      employeeCode: 'KSL-TR-204'
    },
    {
      email: 'peds.consultant@kasralainy.edu.eg',
      fullName: 'Prof. Dr. Salma El-Shazly',
      role: 'consultant',
      specialtyId: 'pediatric_surgery',
      trainingLevel: 'Consultant & Professor of Pediatric Surgery',
      employeeCode: 'KSL-CON-205'
    }
  ];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (const u of demoUsers) {
      await client.query(
        `INSERT INTO users (email, password_hash, full_name, role, specialty_id, training_level, employee_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (email) DO NOTHING`,
        [u.email, passwordHash, u.fullName, u.role, u.specialtyId, u.trainingLevel, u.employeeCode]
      );
    }

    const userRows = await client.query<{ id: string; email: string }>(
      'SELECT id, email FROM users'
    );
    const userIdByEmail = new Map(userRows.rows.map((r) => [r.email, r.id]));

    const existingOps = await client.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM operations'
    );
    if (Number(existingOps.rows[0]?.count || '0') === 0) {
      const sampleOps: SeedOperationSpec[] = [
        {
          caseCode: 'KSL-2026-0001',
          traineeEmail: 'trainee@kasralainy.edu.eg',
          consultantEmail: 'consultant@kasralainy.edu.eg',
          specialtyId: 'vascular_surgery',
          procedureId: 'fem_pop_bypass',
          daysAgo: 18,
          ticketNumber: 'KSL-OR4-26-10412',
          status: 'approved',
          approvalMode: 'as_submitted',
          stepLevels: { 1: 'I', 2: 'S', 3: 'S', 4: 'I', 5: 'S', 7: 'A', 8: 'A', 9: 'S', 10: 'I' },
          complications: ['Severe arterial calcification'],
          traineeNotes: 'Above-knee reversed GSV bypass; calcified CFA clamped carefully.',
          consultantFeedback: 'Good proximal control and conduit handling. Ready to lead proximal anastomosis next case.'
        },
        {
          caseCode: 'KSL-2026-0002',
          traineeEmail: 'trainee@kasralainy.edu.eg',
          consultantEmail: 'consultant@kasralainy.edu.eg',
          specialtyId: 'vascular_surgery',
          procedureId: 'femoral_embolectomy',
          daysAgo: 12,
          ticketNumber: 'KSL-ER-26-10985',
          status: 'approved',
          approvalMode: 'modified',
          stepLevels: { 1: 'I', 2: 'I', 6: 'I', 7: 'S', 9: 'I', 10: 'I' },
          consultantOverrides: { 6: 'S', 7: 'S' },
          complications: ['None (routine anatomy and course)'],
          traineeNotes: 'Emergency acute limb ischemia, Fogarty 4F/3F passes with strong back-bleeding.',
          consultantFeedback: 'Excellent speed and exposure; needed gentle prompting on distal balloon inflation pressure.'
        },
        {
          caseCode: 'KSL-2026-0003',
          traineeEmail: 'trainee@kasralainy.edu.eg',
          consultantEmail: 'consultant@kasralainy.edu.eg',
          specialtyId: 'vascular_surgery',
          procedureId: 'sfa_stenting',
          daysAgo: 7,
          ticketNumber: 'KSL-CATH-26-33104',
          status: 'approved',
          approvalMode: 'as_submitted',
          stepLevels: { 1: 'I', 2: 'I', 3: 'I', 4: 'I', 5: 'S', 6: 'S', 7: 'S', 8: 'A', 9: 'I', 10: 'I' },
          complications: ['Flush or heavily calcified CTO'],
          traineeNotes: 'Contralateral crossover 6F sheath; intraluminal wire crossing after 0.018 support.',
          consultantFeedback: 'Clean US-guided puncture and smooth completion angiogram.'
        },
        {
          caseCode: 'KSL-2026-0004',
          traineeEmail: 'trainee@kasralainy.edu.eg',
          consultantEmail: 'consultant@kasralainy.edu.eg',
          specialtyId: 'vascular_surgery',
          procedureId: 'tibial_angioplasty',
          daysAgo: 2,
          ticketNumber: 'KSL-CATH-26-34890',
          status: 'pending',
          approvalMode: null,
          stepLevels: { 1: 'I', 2: 'I', 3: 'I', 4: 'S', 5: 'S', 6: 'A', 7: 'S', 9: 'I', 10: 'I' },
          complications: ['Subintimal re-entry difficulty', 'Retrograde pedal access required'],
          traineeNotes: 'CLTI diabetic foot case; ATA CTO crossed via retrograde dorsalis pedis puncture.',
          consultantFeedback: ''
        },
        {
          caseCode: 'KSL-2026-0005',
          traineeEmail: 'trainee@kasralainy.edu.eg',
          consultantEmail: 'consultant@kasralainy.edu.eg',
          specialtyId: 'vascular_surgery',
          procedureId: 'saphenous_interposition',
          daysAgo: 1,
          ticketNumber: 'KSL-TRM-26-55211',
          status: 'pending',
          approvalMode: null,
          stepLevels: { 1: 'I', 2: 'S', 3: 'S', 4: 'I', 7: 'S', 8: 'S', 9: 'I', 10: 'I' },
          complications: ['Significant venous or arterial bleeding', 'Unplanned fasciotomy or adjunct procedure'],
          traineeNotes: 'Penetrating thigh trauma; 5cm SFA interposition + prophylactic 4-compartment fasciotomy.',
          consultantFeedback: ''
        },
        {
          caseCode: 'KSL-2026-0006',
          traineeEmail: 'trainee2@kasralainy.edu.eg',
          consultantEmail: 'consultant@kasralainy.edu.eg',
          specialtyId: 'vascular_surgery',
          procedureId: 'fem_pop_bypass',
          daysAgo: 10,
          ticketNumber: 'KSL-OR2-26-22190',
          status: 'approved',
          approvalMode: 'as_submitted',
          stepLevels: { 1: 'I', 2: 'I', 3: 'I', 4: 'I', 5: 'I', 7: 'I', 8: 'S', 9: 'I', 10: 'I' },
          complications: ['None (routine anatomy and course)'],
          traineeNotes: 'Below-knee popliteal bypass with good pedal Doppler signals.',
          consultantFeedback: 'Senior-level execution across nearly all operative stages.'
        },
        {
          caseCode: 'KSL-2026-0007',
          traineeEmail: 'trainee2@kasralainy.edu.eg',
          consultantEmail: 'consultant@kasralainy.edu.eg',
          specialtyId: 'vascular_surgery',
          procedureId: 'sfa_stenting',
          daysAgo: 4,
          ticketNumber: 'KSL-CATH-26-34118',
          status: 'approved',
          approvalMode: 'as_submitted',
          stepLevels: { 1: 'I', 2: 'I', 3: 'I', 4: 'I', 5: 'I', 6: 'I', 7: 'I', 8: 'S', 9: 'I', 10: 'I' },
          complications: ['Tortuous aorto-iliac anatomy'],
          traineeNotes: '6F Destination sheath used to overcome iliac tortuosity; Supera stent deployed.',
          consultantFeedback: 'Strong endovascular troubleshooting.'
        },
        {
          caseCode: 'KSL-2026-0008',
          traineeEmail: 'peds.trainee@kasralainy.edu.eg',
          consultantEmail: 'peds.consultant@kasralainy.edu.eg',
          specialtyId: 'pediatric_surgery',
          procedureId: 'infant_inguinal_herniotomy',
          daysAgo: 6,
          ticketNumber: 'KSL-PED-26-88102',
          status: 'approved',
          approvalMode: 'as_submitted',
          stepLevels: { 1: 'I', 2: 'I', 3: 'I', 4: 'I', 5: 'S', 6: 'S', 7: 'S', 8: 'I', 9: 'S', 10: 'I', 11: 'I' },
          complications: ['Extremely thin or friable sac'],
          traineeNotes: '4-month-old male right inguinal hernia; delicate sac separation from cord structures.',
          consultantFeedback: 'Gentle tissue handling around vas deferens.'
        },
        {
          caseCode: 'KSL-2026-0009',
          traineeEmail: 'peds.trainee@kasralainy.edu.eg',
          consultantEmail: 'peds.consultant@kasralainy.edu.eg',
          specialtyId: 'pediatric_surgery',
          procedureId: 'infant_inguinal_herniotomy',
          daysAgo: 1,
          ticketNumber: 'KSL-PED-26-88419',
          status: 'pending',
          approvalMode: null,
          stepLevels: { 1: 'I', 2: 'I', 3: 'I', 4: 'S', 5: 'S', 6: 'A', 7: 'S', 8: 'S', 9: 'S', 10: 'I', 11: 'I' },
          complications: ['Associated undescended testis or hydrocele'],
          traineeNotes: 'Concomitant communicating hydrocele drained cleanly; testis confirmed in scrotum.',
          consultantFeedback: ''
        }
      ];

      for (const spec of sampleOps) {
        const pack = packManager.getPack(spec.specialtyId);
        if (!pack) continue;
        const traineeId = userIdByEmail.get(spec.traineeEmail);
        const consultantId = userIdByEmail.get(spec.consultantEmail);
        if (!traineeId || !consultantId) continue;

        const { proc, submitted_snapshot, evaluated_snapshot } = buildSnapshots(pack, spec);
        const procDate = new Date(Date.now() - spec.daysAgo * 86400_000)
          .toISOString()
          .slice(0, 10);

        await client.query(
          `INSERT INTO operations (
             case_code, trainee_id, consultant_id, specialty_id, specialty_name,
             procedure_id, procedure_name, procedure_category, template_id,
             procedure_date, hospital_ticket_number, status, approval_mode,
             submitted_snapshot, evaluated_snapshot, trainee_notes,
             consultant_feedback, approved_at, approved_by
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9,
             $10, $11, $12, $13,
             $14::jsonb, $15::jsonb, $16,
             $17, $18, $19
           )`,
          [
            spec.caseCode,
            traineeId,
            consultantId,
            pack.specialty_id,
            pack.specialty_name,
            proc.id,
            proc.name,
            proc.category,
            proc.template,
            procDate,
            spec.ticketNumber,
            spec.status,
            spec.approvalMode,
            JSON.stringify(submitted_snapshot),
            evaluated_snapshot ? JSON.stringify(evaluated_snapshot) : null,
            spec.traineeNotes,
            spec.consultantFeedback,
            spec.status === 'approved' ? new Date(Date.now() - Math.max(0, spec.daysAgo - 1) * 86400_000) : null,
            spec.status === 'approved' ? consultantId : null
          ]
        );
      }

      await client.query(`SELECT setval('operation_case_seq', 9, true)`);
    }

    const existingCbd = await client.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM cbd_assessments'
    );
    if (Number(existingCbd.rows[0]?.count || '0') === 0) {
      const traineeId = userIdByEmail.get('trainee@kasralainy.edu.eg');
      const trainee2Id = userIdByEmail.get('trainee2@kasralainy.edu.eg');
      const consultantId = userIdByEmail.get('consultant@kasralainy.edu.eg');

      if (traineeId && trainee2Id && consultantId) {
        const cbdSeeds = [
          {
            code: 'KSL-CBD-2026-0001',
            traineeId,
            consultantId,
            specialtyId: 'vascular_surgery',
            sessionDate: new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10),
            academicMonth: new Date().toISOString().slice(0, 7),
            caseTopic: 'Rutherford IIb Acute Limb Ischemia Secondary to Popliteal Aneurysm Thrombosis',
            presentationTopic: 'WIfI Classification and Limb Salvage Strategy in Diabetic Foot Ischemia',
            sectionA: {
              clinical_history_and_examination: 'Excellent',
              diagnostic_workup_and_imaging: 'Satisfactory',
              differential_and_decision_making: 'Satisfactory',
              perioperative_and_complication_plan: 'Development Required',
              overall_section_a: 'Satisfactory'
            },
            sectionB: {
              literature_synthesis_and_evidence: 'Excellent',
              slide_clarity_and_structure: 'Excellent',
              time_management_10min: 'Satisfactory',
              qa_defense_and_critical_thinking: 'Satisfactory',
              overall_section_b: 'Excellent'
            },
            entrustability: 2,
            feedback:
              'Strong clinical presentation and ESVS guideline command. Review prophylactic fasciotomy thresholds and reperfusion compartment monitoring.'
          },
          {
            code: 'KSL-CBD-2026-0002',
            traineeId: trainee2Id,
            consultantId,
            specialtyId: 'vascular_surgery',
            sessionDate: new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10),
            academicMonth: new Date().toISOString().slice(0, 7),
            caseTopic: 'Hostile Neck Infrarenal AAA vs. Fenestrated EVAR Candidacy',
            presentationTopic: 'BEST-CLI vs BASIL-2: Conduit Selection in Chronic Limb-Threatening Ischemia',
            sectionA: {
              clinical_history_and_examination: 'Excellent',
              diagnostic_workup_and_imaging: 'Excellent',
              differential_and_decision_making: 'Excellent',
              perioperative_and_complication_plan: 'Satisfactory',
              overall_section_a: 'Excellent'
            },
            sectionB: {
              literature_synthesis_and_evidence: 'Excellent',
              slide_clarity_and_structure: 'Excellent',
              time_management_10min: 'Excellent',
              qa_defense_and_critical_thinking: 'Excellent',
              overall_section_b: 'Excellent'
            },
            entrustability: 3,
            feedback:
              'Outstanding trial appraisal and confident CT angiography sizing. Demonstrates senior-level clinical judgment.'
          }
        ];

        for (const c of cbdSeeds) {
          await client.query(
            `INSERT INTO cbd_assessments (
               assessment_code, trainee_id, consultant_id, specialty_id,
               session_date, academic_month, case_topic, presentation_topic,
               section_a_scores, section_b_scores, entrustability_level, feedback
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12)`,
            [
              c.code,
              c.traineeId,
              c.consultantId,
              c.specialtyId,
              c.sessionDate,
              c.academicMonth,
              c.caseTopic,
              c.presentationTopic,
              JSON.stringify(c.sectionA),
              JSON.stringify(c.sectionB),
              c.entrustability,
              c.feedback
            ]
          );
        }
        await client.query(`SELECT setval('cbd_assessment_seq', 2, true)`);
      }
    }

    await client.query('COMMIT');
    console.log('[Seed] Kasralainy demo users, operations, and CBD assessments verified.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[Seed] Seed failed:', err);
      await pool.end();
      process.exit(1);
    });
}
