import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Shell from './components/shell/Shell';
import FFProvider from './lib/FFProvider';

const Overview = lazy(() => import('./pages/Overview'));
const Studio = lazy(() => import('./pages/Studio'));
const Studio3D = lazy(() => import('./pages/Studio3D'));
const FormulaLab = lazy(() => import('./pages/FormulaLab'));
const Research = lazy(() => import('./pages/Research'));
const Discovery = lazy(() => import('./pages/Discovery'));
const Inverse = lazy(() => import('./pages/Inverse'));
const Animation = lazy(() => import('./pages/Animation'));
const PaletteStudio = lazy(() => import('./pages/PaletteStudio'));
const Gallery = lazy(() => import('./pages/Gallery'));
const Learning = lazy(() => import('./pages/Learning'));
const Settings = lazy(() => import('./pages/Settings'));

function Loading() {
  return <div className="ff-pulse p-6 text-[12px] text-ff-mute">…</div>;
}

export default function App() {
  return (
    <FFProvider>
      <BrowserRouter>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<Overview />} />
              <Route path="studio" element={<Studio />} />
              <Route path="studio3d" element={<Studio3D />} />
              <Route path="formula" element={<FormulaLab />} />
              <Route path="research" element={<Research />} />
              <Route path="discovery" element={<Discovery />} />
              <Route path="inverse" element={<Inverse />} />
              <Route path="animation" element={<Animation />} />
              <Route path="palette" element={<PaletteStudio />} />
              <Route path="gallery" element={<Gallery />} />
              <Route path="learning" element={<Learning />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </FFProvider>
  );
}
