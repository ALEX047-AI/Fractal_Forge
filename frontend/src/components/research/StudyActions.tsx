/** Save / export actions for research study results (resolution, sensitivity, compare). */
import { FileJson, FileSpreadsheet, Save } from 'lucide-react';
import { downloadBlob, downloadCsv, errorText } from '../../api/client';
import { useFF } from '../../lib/store';
import { Button } from '../ui';
import { jobCsvRows, slug, stamp, stripImages, type JobResult } from './lib';

export default function StudyActions({
  result,
  body,
  name
}: {
  result: JobResult;
  body: Record<string, unknown>;
  name: string;
}) {
  const { t, saveExperiment, notify } = useFF();
  const base = `${slug(name, 40)}_${result.kind}`;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button
        size="xs"
        variant="ghost"
        icon={Save}
        onClick={() => {
          saveExperiment({ name, kind: result.kind, config: body, result: stripImages(result) });
          notify(t('research.savedExp'), 'ok');
        }}
      >
        {t('research.saveExp')}
      </Button>
      <Button
        size="xs"
        variant="ghost"
        icon={FileSpreadsheet}
        onClick={async () => {
          try {
            await downloadCsv(jobCsvRows(result), `${base}_${stamp()}.csv`, {
              kind: result.kind,
              request: body,
              config: result.config
            });
          } catch (e) {
            notify(errorText(e), 'err');
          }
        }}
      >
        CSV
      </Button>
      <Button
        size="xs"
        variant="ghost"
        icon={FileJson}
        onClick={() =>
          downloadBlob(
            new Blob(
              [
                JSON.stringify(
                  { schema: `fractalforge.${result.kind}.v1`, request: body, result: stripImages(result) },
                  null,
                  2
                )
              ],
              { type: 'application/json' }
            ),
            `${base}_${stamp()}.json`
          )
        }
      >
        JSON
      </Button>
    </div>
  );
}
