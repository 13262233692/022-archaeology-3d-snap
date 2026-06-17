import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FragmentMeta } from '../../shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const META_FILE_PATH = path.join(__dirname, '../../shared/fragments-meta.json');

export class FragmentService {
  private fragments: FragmentMeta[] = [];

  constructor() {
    this.loadMeta();
  }

  private loadMeta(): void {
    try {
      const rawData = fs.readFileSync(META_FILE_PATH, 'utf-8');
      this.fragments = JSON.parse(rawData) as FragmentMeta[];
    } catch (error) {
      console.error('[FragmentService] 加载碎片元数据失败:', error);
      this.fragments = [];
    }
  }

  public getAllFragments(): FragmentMeta[] {
    return this.fragments;
  }

  public getFragmentById(id: string): FragmentMeta | null {
    return this.fragments.find((f) => f.id === id) ?? null;
  }

  public getFragmentsCount(): number {
    return this.fragments.length;
  }

  public getTotalTriangleCount(): number {
    return this.fragments.reduce((sum, f) => sum + f.triangleCount, 0);
  }
}

export const fragmentService = new FragmentService();
