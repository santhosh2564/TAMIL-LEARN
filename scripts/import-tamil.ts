import * as fs from 'fs';
import * as path from 'path';
import { createRequire } from 'module';
import {
  Activity,
  ActivityCategory,
  ActivityVariant,
  ActivityOption,
  TamilCurriculumManifest,
  TamilModuleManifest
} from '../src/types';
import { ingestTamilImages } from './ingest-tamil-images';
import { getTamilContentOverrides, ContentOverride } from './tamil-content-overrides';

const require = createRequire(import.meta.url);
const xlsx = require('xlsx');

// Primary Authoritative Workbook and Fallbacks
const AUTHORITATIVE_WORKBOOK_PATH = path.resolve('updatedexcelfilesheettamilquestionscorrectedonepi/Tamil_8_Weekly_Modules_Master_Allocation_1178_updated with corrections.xlsx');
const FALLBACK_WORKBOOK_PATH = path.resolve('Tamil_8_Weekly_Modules_Master_Allocation_1178_updated with corrections.xlsx');
const ALLOCATION_WORKBOOK_PATH = path.resolve('Tamil_Fresh_Source_Word_List_FINAL_1059_Allocated_40Days.xlsx');

const OUT_DIR = path.resolve('src/content/class-3/tamil');
const EXISTING_ACTIVITIES_FILE = path.join(OUT_DIR, 'activities.json');

interface RawRecord {
  'Target Word'?: string;
  'Source Type'?: string;
  'Source ID'?: string;
  'FTS ID'?: string;
  'Question ID'?: string | null;
  'Level'?: string | null;
  'Activity'?: string;
  'Question / Instruction'?: string;
  'Options / Units'?: string;
  'Correct Answer'?: string;
  'Source Batch'?: string;
  'Source File'?: string;
  'Picture Required'?: string;
  'Source Meaning / Notes'?: string | number | null;
  'Source Reference / Context'?: string | null;
  'Picture Specification'?: string;
  'Verification Flag'?: string | null;
  'Module'?: string;
  'Position in Module'?: number;
  'Normalized Word'?: string;
  'Master Sequence'?: number;
  'Day'?: string;
  'Day Number'?: number;
  'Position in Day'?: number;
  'Activity Group'?: string;
  image?: {
    path?: string;
    sourcePageUrl?: string;
    license?: string;
    creator?: string;
    attribution?: string;
    imageSource?: string;
    status?: string;
    reviewStatus?: string;
  };
  [key: string]: unknown;
}

export function normalizeTamilCategory(original: string): { category: ActivityCategory; variant: ActivityVariant } {
  const norm = (original || '').trim();
  switch (norm) {
    case 'Picture → Select':
    case 'Picture → Context/Select':
      return { category: 'picture-recognition', variant: 'select' };

    case 'Drag & Drop Missing Unit':
    case 'Drag & Drop Missing Ending':
    case 'Picture → Missing Unit':
    case 'Missing Letter':
      return { category: 'word-completion', variant: 'missing-unit' };

    case 'Arrange Tamil Units':
    case 'Picture → Arrange':
    case 'English Meaning → Arrange Tamil Word':
    case 'English Meaning → Arrange Tamil Units':
      return { category: 'arrange-word', variant: 'arrange' };

    case 'Correct Spelling':
    case 'Picture → Correct Spelling':
    case 'Context → Correct Spelling':
      return { category: 'spelling-choice', variant: 'select' };

    case 'Context → Drag Word':
    case 'Context → Select/Drag':
    case 'Context → Select':
    case 'Context → Select/Drag ':
      return { category: 'context-choice', variant: 'fill-blank' };

    case 'English Meaning → Tamil Word':
      return { category: 'meaning-match', variant: 'translate-select' };

    default:
      console.warn(`Unknown Tamil activity mapping: "${original}". Falling back to spelling-choice::select`);
      return { category: 'spelling-choice', variant: 'select' };
  }
}

function parseLevel(levelStr?: string | null): number {
  if (!levelStr) return 1;
  const l = levelStr.toLowerCase();
  if (l.includes('easy')) return 1;
  if (l.includes('medium')) return 2;
  if (l.includes('hard')) return 3;
  return 1;
}

function parseModuleNumber(modStr?: string | null): number {
  if (!modStr) return 1;
  const m = String(modStr).match(/\d+/);
  return m ? parseInt(m[0], 10) : 1;
}

function parseDayNumber(dayVal?: string | number | null): number | undefined {
  if (dayVal === undefined || dayVal === null) return undefined;
  if (typeof dayVal === 'number') return dayVal;
  const m = String(dayVal).match(/\d+/);
  return m ? parseInt(m[0], 10) : undefined;
}

function splitDelimited(str?: string): string[] {
  if (!str) return [];
  const delimiter = str.includes('|') ? '|' : (str.includes('/') ? '/' : '|');
  return str.split(delimiter).map(s => s.trim()).filter(Boolean);
}

export function normalizeRecord(
  rec: RawRecord,
  availableImageIds: Set<string> = new Set(),
  manifest?: Record<string, unknown>
): Activity {
  const sourceId = (rec['Source ID'] || rec['Question ID'] || rec['FTS ID'] || `REC_${rec['Master Sequence']}`).trim().toUpperCase();
  const rawActivity = (rec['Activity'] || '').trim();
  const pr = (rec['Picture Required'] || '').trim().toLowerCase();
  let { category, variant } = normalizeTamilCategory(rawActivity);

  // Exceptions where no image exists
  const isExplicitNoImageException = ['FTS0080', 'FTS0903', 'FTS0500', 'FTS0552', 'FTS0553', 'FTS0554'].includes(sourceId);

  // If activity is marked picture-recognition but no picture exists or PR is no, fallback to spelling-choice
  if ((category === 'picture-recognition' && pr === 'no') || (isExplicitNoImageException && category === 'picture-recognition')) {
    category = 'spelling-choice';
    variant = 'select';
  }

  const moduleNum = parseModuleNumber(rec['Module']);
  const dayNum = parseDayNumber(rec['Day Number'] ?? rec['Day']);
  const levelNum = parseLevel(rec['Level']);
  const targetWord = rec['Target Word']?.trim() || '';
  const correctAnswer = rec['Correct Answer']?.trim() || targetWord;
  const rawInstruction = (rec['Question / Instruction'] || '').trim();

  let prompt = rawInstruction;
  let template: string | undefined;
  const rawOptionsUnits = rec['Options / Units'];
  const tokens = splitDelimited(rawOptionsUnits);

  // Apply targeted orthographic/lexical fixes on tokens if not using overrides
  if (sourceId === 'Q090') {
    const idx = tokens.indexOf('பதட்டம்');
    if (idx !== -1) tokens[idx] = 'பதற்றல்';
  } else if (sourceId === 'Q073') {
    const idx = tokens.indexOf('தோன்றுகிற');
    if (idx !== -1) tokens[idx] = 'தோன்றின';
  } else if (sourceId === 'Q042') {
    const idx = tokens.indexOf('கவி');
    if (idx !== -1) tokens[idx] = 'கவிதை';
  } else if (sourceId === 'Q060') {
    prompt = 'ஒரு வேலையைச் செய்ய ஒருவருக்குத் தேவையான கல்வி மற்றும் அனுபவத்தை ______ என்பார்கள்.';
    const idx = tokens.indexOf('திறமை');
    if (idx !== -1) tokens[idx] = 'வளர்ச்சி';
  } else if (sourceId === 'Q065') {
    const idx = tokens.indexOf('பயம்');
    if (idx !== -1) tokens[idx] = 'பயணம்';
  } else if (sourceId === 'Q050') {
    const idx = tokens.indexOf('கூடை');
    if (idx !== -1) tokens[idx] = 'கூட்டு';
  } else if (sourceId === 'Q006') {
    const idx = tokens.findIndex(t => t === 'மண்' || t === 'மண');
    if (idx !== -1) tokens[idx] = 'மன';
  } else if (sourceId === 'Q025') {
    tokens.length = 0;
    tokens.push('வா', 'லி', 'னொ');
  } else if (sourceId === 'FTS0171') {
    const idx = tokens.indexOf('ற்');
    if (idx !== -1) tokens[idx] = 'லை';
  } else if (sourceId === 'FTS0614') {
    if (tokens.length >= 4 && tokens[3] === 'நிந்தனை') {
      tokens[3] = 'நிந்தலை';
    }
  } else if (sourceId === 'FTS0677') {
    const idx = tokens.indexOf('ர');
    if (idx !== -1) tokens[idx] = 'ரி';
  }

  if (category === 'word-completion') {
    if (prompt.includes('__') && !prompt.includes('[blank]')) {
      prompt = prompt.replace(/_{2,}/g, '[blank]');
    }

    const matchingOption = tokens.find(t => targetWord.includes(t));
    if (matchingOption) {
      template = targetWord.replace(matchingOption, '_');
    } else {
      const prefixMatch = prompt.match(/([^\s—–]+)\[blank\]/);
      if (prefixMatch) {
        template = prefixMatch[1] + '_';
      }
    }
  }

  let options: ActivityOption[] | undefined;
  let units: string[] | undefined;

  if (category === 'arrange-word') {
    units = tokens;
    options = units.map((u, i) => ({
      id: String(i + 1),
      label: u
    }));
  } else {
    options = tokens.map((optText, i) => ({
      id: String.fromCharCode(65 + i),
      label: optText
    }));
  }

  // Image handling: strict Source ID resolution
  let imageAssetId: string | undefined;
  const hasImageInArchive = availableImageIds.has(sourceId);
  const isPictureRequired = (rawActivity.startsWith('Picture →') || pr === 'yes') && !isExplicitNoImageException;

  if (hasImageInArchive && isPictureRequired) {
    imageAssetId = `class3-tamil-picture-${sourceId.toLowerCase()}`;
  }

  const activity: Activity = {
    id: sourceId,
    classLevel: 3,
    subject: 'Tamil',
    language: 'ta-IN',
    module: moduleNum,
    day: dayNum,
    level: levelNum,
    targetWord: targetWord,
    category,
    variant,
    prompt: prompt || targetWord,
    correctAnswer,
    learningObjective: `${rawActivity} recognition and practice for ${targetWord}`,
    source: {
      workbook: 'Tamil_8_Weekly_Modules_Master_Allocation_1178_updated with corrections.xlsx',
      questionId: (rec['Question ID'] || sourceId) as string,
      ftsId: (rec['FTS ID'] || (sourceId.startsWith('FTS') ? sourceId : undefined)) as string | undefined,
      originalActivity: rawActivity
    },
    metadata: {
      positionInModule: rec['Position in Module'],
      positionInDay: rec['Position in Day'],
      dayNumber: dayNum,
      activityGroup: rec['Activity Group'] || category,
      masterSequence: rec['Master Sequence'],
      sourceBatch: rec['Source Batch'],
      sourceMeaningNotes: rec['Source Meaning / Notes'],
      sourceReferenceContext: rec['Source Reference / Context'],
      pictureSpecification: rec['Picture Specification'],
      verificationFlag: rec['Verification Flag'],
      imageMeta: imageAssetId ? { path: `/images/tamil-vocabulary/${sourceId}.jpg` } : null
    }
  };

  if (options && options.length > 0) {
    activity.options = options;
  }
  if (units && units.length > 0) {
    activity.units = units;
  }
  if (template) {
    activity.template = template;
  }
  if (imageAssetId) {
    activity.image = {
      type: 'image',
      source: imageAssetId,
      alt: targetWord
    };
    activity.needsImage = true;
  } else {
    activity.needsImage = false;
  }

  return activity;
}

export function importTamilContent() {
  console.log('=== Ingesting Tamil Assets & Regenerating Content ===');
  
  // Step 1: Ingest images from archive to public and generate asset-manifest.json
  const ingestionResult = ingestTamilImages();
  console.log(`Ingestion complete: ${ingestionResult.mappedSourceIds} images mapped to Source IDs.`);

  // Load updated asset manifest
  const assetManifestFile = path.join(OUT_DIR, 'asset-manifest.json');
  const assetManifest: Record<string, unknown> = fs.existsSync(assetManifestFile)
    ? JSON.parse(fs.readFileSync(assetManifestFile, 'utf8'))
    : {};

  // Find all available Source IDs
  const availableImageIds = new Set<string>();
  const idRegex = /(?:^|[^A-Za-z0-9])(FTS\d{4}|Q\d{3})(?:[^A-Za-z0-9]|$)/i;
  for (const k of Object.keys(assetManifest)) {
    const m = k.match(idRegex);
    if (m) availableImageIds.add(m[1].toUpperCase());
  }

  // Step 2: Resolve Authoritative Workbook
  const mainWorkbookPath = fs.existsSync(AUTHORITATIVE_WORKBOOK_PATH)
    ? AUTHORITATIVE_WORKBOOK_PATH
    : (fs.existsSync(FALLBACK_WORKBOOK_PATH) ? FALLBACK_WORKBOOK_PATH : null);

  if (!mainWorkbookPath) {
    throw new Error(
      `Authoritative Tamil workbook not found! Looked for:\n  - ${AUTHORITATIVE_WORKBOOK_PATH}\n  - ${FALLBACK_WORKBOOK_PATH}\nRefusing to fall back to older workbooks.`
    );
  }

  console.log('Loading Tamil dataset from authoritative workbook:', mainWorkbookPath);
  const wb = xlsx.readFile(mainWorkbookPath);
  const masterSheet = wb.Sheets['Master Allocation'];
  if (!masterSheet) {
    throw new Error(`Master Allocation sheet not found in workbook ${mainWorkbookPath}`);
  }

  const masterRows: RawRecord[] = xlsx.utils.sheet_to_json(masterSheet);
  console.log(`Total rows read from Master Allocation: ${masterRows.length}`);
  if (masterRows.length !== 1178) {
    console.warn(`WARNING: Expected 1,178 records, found ${masterRows.length}`);
  }

  // Step 3: Load allocation workbook (for 40-day allocation fields: Day, Day Number, Position in Day, Activity Group)
  const allocMap = new Map<string, RawRecord>();
  if (fs.existsSync(ALLOCATION_WORKBOOK_PATH)) {
    console.log('Loading 40-day allocation mapping from:', ALLOCATION_WORKBOOK_PATH);
    const allocWb = xlsx.readFile(ALLOCATION_WORKBOOK_PATH);
    const allocSheet = allocWb.Sheets['Master Allocation'];
    if (allocSheet) {
      const allocRows: RawRecord[] = xlsx.utils.sheet_to_json(allocSheet);
      for (const r of allocRows) {
        const sid = (r['Source ID'] || r['Question ID'] || r['FTS ID'] || '').trim().toUpperCase();
        if (sid) allocMap.set(sid, r);
      }
    }
  } else {
    console.warn('Allocation workbook not found at:', ALLOCATION_WORKBOOK_PATH);
  }

  // Step 4: Load explicit content overrides
  const overridesMap = getTamilContentOverrides();
  console.log(`Loaded ${overridesMap.size} explicit content overrides.`);

  // Step 5: Read existing activities ONLY for verified image metadata preservation
  const existingActivitiesMap = new Map<string, Activity>();
  if (fs.existsSync(EXISTING_ACTIVITIES_FILE)) {
    try {
      const existing: Activity[] = JSON.parse(fs.readFileSync(EXISTING_ACTIVITIES_FILE, 'utf8'));
      for (const act of existing) {
        existingActivitiesMap.set(act.id.toUpperCase(), act);
      }
    } catch (e) {
      console.warn('Could not read existing activities for image preservation:', e);
    }
  }

  // Step 6: Process and normalize records with strict precedence:
  // Precedence: Explicit Overrides > Updated Authoritative Workbook > Asset Metadata
  const allActivities: Activity[] = [];
  const moduleActivitiesMap = new Map<number, Activity[]>();

  for (let pos = 0; pos < masterRows.length; pos++) {
    const row = { ...masterRows[pos] };
    const sid = (row['Source ID'] || row['Question ID'] || row['FTS ID'] || `REC_${row['Master Sequence']}`).trim().toUpperCase();

    // Merge 40-day allocation metadata
    const alloc = allocMap.get(sid);
    if (alloc) {
      if (!row['Day'] && alloc['Day']) row['Day'] = alloc['Day'];
      if (row['Day Number'] === undefined && alloc['Day Number'] !== undefined) row['Day Number'] = alloc['Day Number'];
      if (row['Position in Day'] === undefined && alloc['Position in Day'] !== undefined) row['Position in Day'] = alloc['Position in Day'];
      if (!row['Activity Group'] && alloc['Activity Group']) row['Activity Group'] = alloc['Activity Group'];
    }

    const normalized = normalizeRecord(row, availableImageIds, assetManifest);

    // Preserve verified image assets and metadata from existing JSON if not present
    const existing = existingActivitiesMap.get(sid);
    if (existing) {
      if (existing.image && !normalized.image) {
        normalized.image = existing.image;
        normalized.needsImage = existing.needsImage;
      }
      if (existing.metadata?.imageMeta && !normalized.metadata?.imageMeta) {
        normalized.metadata.imageMeta = existing.metadata.imageMeta;
      }
    }

    // Apply explicit override if defined
    const override = overridesMap.get(sid);
    if (override) {
      if (override.prompt) normalized.prompt = override.prompt;
      if (override.options) normalized.options = override.options;
      if (override.units) normalized.units = override.units;
      if (override.category) {
        normalized.category = override.category;
        normalized.variant = override.variant;
      }
      if (override.template) normalized.template = override.template;
      if (override.correctAnswer) normalized.correctAnswer = override.correctAnswer;

      normalized.source.divergesFromWorkbook = true;
      normalized.source.divergentFields = override.divergentFields || ['options'];
    } else {
      delete (normalized.source as any).divergesFromWorkbook;
      delete (normalized.source as any).divergentFields;
    }

    const modNum = normalized.module || 1;
    if (!moduleActivitiesMap.has(modNum)) {
      moduleActivitiesMap.set(modNum, []);
    }
    moduleActivitiesMap.get(modNum)!.push(normalized);
    allActivities.push(normalized);
  }

  // Sort allActivities by Master Sequence (1..1178) to preserve canonical order
  allActivities.sort((a, b) => {
    const seqA = Number(a.metadata?.masterSequence || 0);
    const seqB = Number(b.metadata?.masterSequence || 0);
    return seqA - seqB;
  });

  console.log(`Total normalized Tamil activities: ${allActivities.length}`);
  const withImages = allActivities.filter(a => a.needsImage);
  console.log(`Activities with verified Source-ID images: ${withImages.length}`);

  // Write output files
  if (!fs.existsSync(OUT_DIR)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }

  // 1. Unified activities.json
  fs.writeFileSync(
    path.join(OUT_DIR, 'activities.json'),
    JSON.stringify(allActivities, null, 2),
    'utf8'
  );

  // Build module & day summaries for manifest
  const moduleSummaries: {
    module: number;
    title: string;
    totalActivities: number;
    days: {
      day: number;
      totalCount: number;
      activityTypesCount?: number;
      activityDistribution?: Record<string, number>;
    }[];
  }[] = [];

  for (let modNum = 1; modNum <= 8; modNum++) {
    const modActs = moduleActivitiesMap.get(modNum) || [];

    // Sort module activities by day, then positionInDay
    modActs.sort((a, b) => {
      const dayA = a.day || 1;
      const dayB = b.day || 1;
      if (dayA !== dayB) return dayA - dayB;
      const posA = Number(a.metadata?.positionInDay || 0);
      const posB = Number(b.metadata?.positionInDay || 0);
      return posA - posB;
    });

    const daysSummary: {
      day: number;
      totalCount: number;
      activityTypesCount?: number;
      activityDistribution?: Record<string, number>;
    }[] = [];

    for (let d = 1; d <= 5; d++) {
      const dayActs = modActs.filter(a => a.day === d);
      const actDist: Record<string, number> = {};
      for (const a of dayActs) {
        const cat = a.source?.originalActivity || a.category;
        actDist[cat] = (actDist[cat] || 0) + 1;
      }
      daysSummary.push({
        day: d,
        totalCount: dayActs.length,
        activityTypesCount: Object.keys(actDist).length,
        activityDistribution: actDist
      });
    }

    moduleSummaries.push({
      module: modNum,
      title: `தொகுதி ${modNum} (Module ${modNum})`,
      totalActivities: modActs.length,
      days: daysSummary
    });

    // Write per-module folder files
    const modDir = path.join(OUT_DIR, `module-${modNum}`);
    if (!fs.existsSync(modDir)) {
      fs.mkdirSync(modDir, { recursive: true });
    }

    fs.writeFileSync(
      path.join(modDir, 'activities.json'),
      JSON.stringify(modActs, null, 2),
      'utf8'
    );

    const modManifest: TamilModuleManifest = {
      module: modNum,
      title: `தொகுதி ${modNum} (Module ${modNum})`,
      classLevel: 3,
      subject: 'Tamil',
      activityCount: modActs.length,
      totalActivities: modActs.length,
      days: daysSummary,
      supportedCategories: [
        'picture-recognition',
        'word-completion',
        'arrange-word',
        'spelling-choice',
        'context-choice',
        'meaning-match'
      ],
      version: '2.1.0'
    };

    fs.writeFileSync(
      path.join(modDir, 'manifest.json'),
      JSON.stringify(modManifest, null, 2),
      'utf8'
    );
  }

  // 2. Curriculum manifest
  const manifest: TamilCurriculumManifest = {
    classLevel: 3,
    subject: 'Tamil',
    language: 'ta-IN',
    version: '2.1.0',
    sourceVersion: 'Tamil 8 Weekly Modules Master Allocation 1178 updated with corrections (Tamil_8_Weekly_Modules_Master_Allocation_1178_updated with corrections.xlsx)',
    generatedDate: new Date().toISOString(),
    activityCount: allActivities.length,
    totalActivities: allActivities.length,
    moduleCount: 8,
    supportedCategories: [
      'picture-recognition',
      'word-completion',
      'arrange-word',
      'spelling-choice',
      'context-choice',
      'meaning-match'
    ],
    modules: moduleSummaries
  };

  fs.writeFileSync(
    path.join(OUT_DIR, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );

  console.log('Tamil content successfully imported and written to:', OUT_DIR);
  return { allActivities, manifest, assetManifest };
}

// Execute if run directly from CLI
const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/import-tamil.ts');
if (isDirectRun) {
  importTamilContent();
}
