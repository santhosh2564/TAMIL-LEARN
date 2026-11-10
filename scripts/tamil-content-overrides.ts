import * as fs from 'fs';
import * as path from 'path';
import { ActivityCategory, ActivityOption, ActivityVariant } from '../src/types';

/**
 * Interface representing an explicit content override.
 * 
 * Precedence Rule:
 * 1. Explicit Overrides (this file / tamil-content-overrides.json)
 * 2. Authoritative Updated Workbook ('Tamil_8_Weekly_Modules_Master_Allocation_1178_updated with corrections.xlsx')
 * 3. Asset Metadata (image mapping & provenance)
 * 
 * Crucially, previously generated activities.json MUST NEVER act as an implicit override source.
 */
export interface ContentOverride {
  id: string;
  reason: string;
  divergentFields: string[];
  options?: ActivityOption[];
  units?: string[];
  prompt?: string;
  category?: ActivityCategory;
  variant?: ActivityVariant;
  template?: string;
  correctAnswer?: string;
}

const OVERRIDES_FILE = path.resolve('scripts/tamil-content-overrides.json');

let _overridesCache: Map<string, ContentOverride> | null = null;

export function getTamilContentOverrides(): Map<string, ContentOverride> {
  if (_overridesCache) return _overridesCache;

  if (!fs.existsSync(OVERRIDES_FILE)) {
    console.warn(`[ContentOverrides] Overrides file not found at ${OVERRIDES_FILE}`);
    _overridesCache = new Map();
    return _overridesCache;
  }

  const list: ContentOverride[] = JSON.parse(fs.readFileSync(OVERRIDES_FILE, 'utf8'));
  _overridesCache = new Map(list.map(o => [o.id.toUpperCase(), o]));
  return _overridesCache;
}

