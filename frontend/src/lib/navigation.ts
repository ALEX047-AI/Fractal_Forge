import {
  Box,
  Clapperboard,
  Compass,
  GraduationCap,
  Images,
  LayoutDashboard,
  Microscope,
  Palette,
  ScanSearch,
  Settings,
  Sigma,
  Sparkles,
  type LucideIcon
} from 'lucide-react';

export interface Workspace {
  path: string;
  key: string;
  icon: LucideIcon;
  end?: boolean;
}

export const WORKSPACES: Workspace[] = [
  { path: '/', key: 'nav.overview', icon: LayoutDashboard, end: true },
  { path: '/studio', key: 'nav.studio', icon: Sparkles },
  { path: '/studio3d', key: 'nav.studio3d', icon: Box },
  { path: '/formula', key: 'nav.formula', icon: Sigma },
  { path: '/research', key: 'nav.research', icon: Microscope },
  { path: '/discovery', key: 'nav.discovery', icon: Compass },
  { path: '/inverse', key: 'nav.inverse', icon: ScanSearch },
  { path: '/animation', key: 'nav.animation', icon: Clapperboard },
  { path: '/palette', key: 'nav.palette', icon: Palette },
  { path: '/gallery', key: 'nav.gallery', icon: Images },
  { path: '/learning', key: 'nav.learning', icon: GraduationCap },
  { path: '/settings', key: 'nav.settings', icon: Settings }
];
