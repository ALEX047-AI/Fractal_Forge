/** Smoke test: the Research Lab and Discovery pages render every tab without runtime errors. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Discovery from '../../pages/Discovery';
import Research from '../../pages/Research';
import FFProvider from '../../lib/FFProvider';

const fam = (id: string, name: string, span: number) => ({
  id,
  kind: 'escape',
  name: [name, name],
  formula: '',
  view: { center_x: 0, center_y: 0, span },
  smooth: true,
  params: [{ key: 'max_iter', label: ['Итерации', 'Iterations'], type: 'int', default: 300 }]
});
const CATALOG = {
  version: '1.0.0',
  engine: 'test',
  fractals: [fam('mandelbrot', 'Mandelbrot', 3.4), fam('julia', 'Julia', 3.2)],
  three_d: [],
  palettes: [],
  color_modes: [],
  formula: { functions: [], constants: [], variables: [], examples: [] },
  discovery: {
    spaces: { julia: { c_re: [-1.6, 0.6, 'lin', 'float'], c_im: [-1.1, 1.1, 'lin', 'float'] } },
    weights: { entropy: 1, edge_density: 1, complexity: 1, diversity: 1, dimension: 0.5 },
    metrics: []
  },
  research: { targets: ['set', 'boundary', 'exterior'], references: [] },
  animation: { easings: [], formats: [] },
  limits: {
    max_render_pixels: 1,
    max_export_pixels: 1,
    max_side: 1,
    max_iter: 20000,
    max_3d_pixels: 1,
    max_animation_frames: 1
  }
};

beforeEach(() => {
  // Recent Node versions define their own localStorage global (without methods unless configured),
  // which can shadow the jsdom one; clear it only when it is a real Storage.
  const storage = globalThis.localStorage as Partial<Storage> | undefined;
  storage?.clear?.();
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const body = url.includes('/api/catalog')
        ? CATALOG
        : url.includes('/api/health')
          ? { status: 'ok', engine: 'test-engine', version: '1', jit: '', jit_available: false, ffmpeg: false }
          : url.includes('/api/library') || url.includes('/api/research/studies')
            ? []
            : url.includes('/api/autosave')
              ? null
              : { detail: 'not mocked' };
      return Promise.resolve(
        new Response(JSON.stringify(body), {
          status: url.includes('/api/render') ? 500 : 200,
          headers: { 'Content-Type': 'application/json' }
        })
      );
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

async function mount(ui: React.ReactNode) {
  await act(async () => {
    render(
      <FFProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </FFProvider>
    );
    await Promise.resolve();
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
}

describe('Research page', () => {
  it('renders every tab', async () => {
    await mount(<Research />);
    expect(screen.getAllByText(/Методика и ограничения/).length).toBeGreaterThan(0);
    for (const name of [
      'Изображение',
      'Пакетный анализ',
      'Сохранённые исследования',
      'Разрешение',
      'Чувствительность',
      'Сравнение',
      'Валидация',
      /Эксперименты/
    ]) {
      await act(async () => {
        fireEvent.click(screen.getByRole('tab', { name }));
        await Promise.resolve();
      });
    }
    expect(screen.getAllByText('Экспериментов пока нет').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Пакетный анализ изображений').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Сохранённых исследований пока нет/).length).toBeGreaterThan(0);
  });
});

describe('Discovery page', () => {
  it('renders the configuration from the catalogue and the disclaimer', async () => {
    await mount(<Discovery />);
    expect(screen.getByText(/не доказательство открытия новых математических объектов/)).toBeInTheDocument();
    expect(screen.getAllByText('c_re').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /Запустить поиск/ })[0]).toBeEnabled();
  });
});
