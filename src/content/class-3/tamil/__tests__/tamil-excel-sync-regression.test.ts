import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { ArrangeWordEvaluator } from '../../../../engine/evaluators/ArrangeWordEvaluator';
import { Activity } from '../../../../types';

describe('Tamil Excel-to-JSON Synchronization & Regression Suite', () => {
  const activitiesPath = path.resolve('src/content/class-3/tamil/activities.json');
  const manifestPath = path.resolve('src/content/class-3/tamil/manifest.json');
  const publicDir = path.resolve('public');

  expect(fs.existsSync(activitiesPath)).toBe(true);
  const activities: Activity[] = JSON.parse(fs.readFileSync(activitiesPath, 'utf8'));
  const activityMap = new Map<string, Activity>(activities.map(a => [a.id, a]));

  const evaluator = new ArrangeWordEvaluator();

  it('1. Dataset Integrity: Contains exactly 1,178 unique records across 8 modules and 40 days', () => {
    expect(activities.length).toBe(1178);

    const ids = new Set<string>();
    const moduleCounts: Record<number, number> = {};
    const dayCounts: Record<string, number> = {};

    for (const act of activities) {
      expect(ids.has(act.id)).toBe(false);
      ids.add(act.id);

      const m = act.module || 0;
      const d = act.day || 0;
      expect(m).toBeGreaterThanOrEqual(1);
      expect(m).toBeLessThanOrEqual(8);
      expect(d).toBeGreaterThanOrEqual(1);
      expect(d).toBeLessThanOrEqual(5);

      moduleCounts[m] = (moduleCounts[m] || 0) + 1;
      dayCounts[`M${m}_D${d}`] = (dayCounts[`M${m}_D${d}`] || 0) + 1;
    }

    expect(ids.size).toBe(1178);
    expect(Object.keys(moduleCounts).length).toBe(8);
    expect(Object.keys(dayCounts).length).toBe(40);
  });

  it('2. Unicode & Text Integrity: Zero corruption characters across all records', () => {
    const corruptRegex = /\uFFFD|\u0000/;
    for (const act of activities) {
      expect(corruptRegex.test(act.prompt)).toBe(false);
      expect(corruptRegex.test(act.targetWord || '')).toBe(false);
      const answerStr = Array.isArray(act.correctAnswer) ? act.correctAnswer.join('') : (act.correctAnswer || '');
      expect(corruptRegex.test(answerStr)).toBe(false);
      if (act.options) {
        for (const opt of act.options) {
          expect(corruptRegex.test(opt.label)).toBe(false);
        }
      }
      if (act.units) {
        for (const u of act.units) {
          expect(corruptRegex.test(u)).toBe(false);
        }
      }
    }
  });

  it('3. Regression Test FTS0031: Correctly configured as Arrange Tamil Units with updated prompt and solvable units', () => {
    const act = activityMap.get('FTS0031');
    expect(act).toBeDefined();
    if (!act) return;

    // Must be arrange-word category and arrange variant, NOT spelling-choice
    expect(act.category).toBe('arrange-word');
    expect(act.variant).toBe('arrange');
    expect(act.source?.originalActivity).toBe('Arrange Tamil Units');

    // Instruction prompt
    expect(act.prompt).toBe('எழுத்துத் தொகுதிகளைச் சரியான வரிசையில் அமைக்கவும்.');

    // Word and Answer
    expect(act.targetWord).toBe('அமுதம்');
    expect(act.correctAnswer).toBe('அமுதம்');

    // Units and Options
    expect(act.units).toEqual(['ம்', 'அ', 'மு', 'த']);
    expect(act.options).toBeDefined();
    expect(act.options?.length).toBe(4);
    expect(act.options?.map(o => o.label)).toEqual(['ம்', 'அ', 'மு', 'த']);

    // Evaluation: correctly ordered tokens ['2', '3', '4', '1'] ('அ' + 'மு' + 'த' + 'ம்') = 'அமுதம்'
    const correctEval = evaluator.evaluate(act, ['2', '3', '4', '1']);
    expect(correctEval.correct).toBe(true);

    // Wrong sequence fails
    const wrongEval = evaluator.evaluate(act, ['1', '2', '3', '4']);
    expect(wrongEval.correct).toBe(false);
  });

  it('4. Regression Test FTS0028: Picture -> Arrange with preserved image asset and solvable units', () => {
    const act = activityMap.get('FTS0028');
    expect(act).toBeDefined();
    if (!act) return;

    // Arrange interaction
    expect(act.category).toBe('arrange-word');
    expect(act.variant).toBe('arrange');
    expect(act.source?.originalActivity).toBe('Picture → Arrange');

    // Prompt and Answer
    expect(act.prompt).toBe('படத்தில் காணப்படும் பொருளுக்கான தமிழ்ச் சொல்லின் எழுத்துத் தொகுதிகளைச் சரியான வரிசையில் அமைக்கவும்.');
    expect(act.targetWord).toBe('அப்பளம்');
    expect(act.correctAnswer).toBe('அப்பளம்');

    // Units
    expect(act.units).toEqual(['அ', 'ப்', 'ள', 'ம்', 'ப']);

    // Image asset mapping
    expect(act.needsImage).toBe(true);
    expect(act.image).toBeDefined();
    expect(act.image?.source).toBe('class3-tamil-picture-fts0028');
    expect(act.image?.alt).toBe('அப்பளம்');

    // Image file exists on disk
    const imagePath = path.join(publicDir, 'images/tamil-vocabulary/FTS0028.jpg');
    expect(fs.existsSync(imagePath)).toBe(true);

    // Evaluation: ['1', '2', '5', '3', '4'] ('அ' + 'ப்' + 'ப' + 'ள' + 'ம்') = 'அப்பளம்'
    const correctEval = evaluator.evaluate(act, ['1', '2', '5', '3', '4']);
    expect(correctEval.correct).toBe(true);

    // Wrong sequence fails
    const wrongEval = evaluator.evaluate(act, ['1', '2', '3', '4', '5']);
    expect(wrongEval.correct).toBe(false);
  });

  it('5. Source Precedence: All records reference authoritative workbook', () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    expect(manifest.sourceVersion).toContain('Tamil_8_Weekly_Modules_Master_Allocation_1178_updated with corrections.xlsx');

    for (const act of activities) {
      expect(act.source?.workbook).toBe('Tamil_8_Weekly_Modules_Master_Allocation_1178_updated with corrections.xlsx');
    }

    // Verify other workbook-corrected questions
    const fts430 = activityMap.get('FTS0430');
    expect(fts430?.category).toBe('arrange-word');
    expect(fts430?.source?.originalActivity).toBe('Arrange Tamil Units');

    const fts523 = activityMap.get('FTS0523');
    expect(fts523?.category).toBe('arrange-word');
    expect(fts523?.source?.originalActivity).toBe('Arrange Tamil Units');
  });
});
