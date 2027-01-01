import * as fs from 'fs';
import * as path from 'path';
import { parseYamlWithTags } from './yamlParser';

export interface BoardTypeDef {
  id: number;
  name: string;
  max_tx_pdo: number;
  max_rx_pdo: number;
}

interface BoardConfig {
  board_types: BoardTypeDef[];
}

let cachedBoardTypes: BoardTypeDef[] | null = null;

function loadBoardConfig(extensionPath: string): BoardConfig {
  const yamlPath = path.join(
    extensionPath,
    'assets',
    'constants',
    'board_types.yaml',
  );
  const text = fs.readFileSync(yamlPath, 'utf-8');
  return parseYamlWithTags(text) as BoardConfig;
}

/** Board type as a number, from a numeric or "0x05"-style value */
export function normalizeBoardType(raw: unknown, fallback = 3): number {
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const parsed = raw.toLowerCase().startsWith('0x')
      ? parseInt(raw.slice(2), 16)
      : Number(raw);
    if (!isNaN(parsed)) return parsed;
  }
  return fallback;
}

export function getBoardTypes(extensionPath: string): BoardTypeDef[] {
  if (!cachedBoardTypes) {
    const raw = loadBoardConfig(extensionPath).board_types;
    cachedBoardTypes = raw.map(bt => ({
      ...bt,
      id: typeof bt.id === 'number' ? bt.id : parseInt(String(bt.id), 16),
    }));
  }
  return cachedBoardTypes;
}
