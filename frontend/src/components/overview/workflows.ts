import { Box, Clapperboard, Compass, GraduationCap, Microscope, Sigma, Sparkles, type LucideIcon } from 'lucide-react';

export interface Workflow {
  path: string;
  key: string;
  desc: string;
  icon: LucideIcon;
}

/** Main workflows shown on the home page (labels reuse nav.* keys). */
export const WORKFLOWS: Workflow[] = [
  { path: '/studio', key: 'nav.studio', desc: 'ov.wf.studio', icon: Sparkles },
  { path: '/formula', key: 'nav.formula', desc: 'ov.wf.formula', icon: Sigma },
  { path: '/research', key: 'nav.research', desc: 'ov.wf.research', icon: Microscope },
  { path: '/discovery', key: 'nav.discovery', desc: 'ov.wf.discovery', icon: Compass },
  { path: '/studio3d', key: 'nav.studio3d', desc: 'ov.wf.studio3d', icon: Box },
  { path: '/animation', key: 'nav.animation', desc: 'ov.wf.animation', icon: Clapperboard },
  { path: '/learning', key: 'nav.learning', desc: 'ov.wf.learning', icon: GraduationCap }
];
