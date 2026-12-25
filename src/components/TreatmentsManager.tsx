import React, { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { TranslationPack } from '../i18n/translations';
import { TreatmentItemRecord } from '../types/clinic';

interface TreatmentsManagerProps {
  t: TranslationPack;
  sessionToken: string;
  treatments: TreatmentItemRecord[];
  onTreatmentsUpdated: (treatments: TreatmentItemRecord[]) => void;
  onUnauthorized: () => void;
}

interface DraftTreatment {
  sortOrder: number;
  codeLabel: string;
  title: string;
  description: string;
}

export function TreatmentsManager({
  t,
  sessionToken,
  treatments,
  onTreatmentsUpdated,
  onUnauthorized,
}: TreatmentsManagerProps) {
  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<Record<string, DraftTreatment>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string | undefined>>({});

  function getDraft(item: TreatmentItemRecord): DraftTreatment {
    return (
      drafts[item.id] ?? {
        sortOrder: item.sortOrder,
        codeLabel: item.codeLabel,
        title: item.title,
        description: item.description,
      }
    );
  }

  function updateDraft(item: TreatmentItemRecord, patch: Partial<DraftTreatment>) {
    setDrafts((prev) => ({
      ...prev,
      [item.id]: {
        ...getDraft(item),
        ...patch,
      },
    }));
  }

  async function parseTreatmentsResponse(res: Response): Promise<{
    treatments?: TreatmentItemRecord[];
    error?: string;
  }> {
    const rawText = await res.text();
    if (!rawText) {
      return {};
    }
    try {
      return JSON.parse(rawText) as {
        treatments?: TreatmentItemRecord[];
        error?: string;
      };
    } catch {
      return {
        error: `${t.portal.treatmentSaveError} (HTTP ${res.status})`,
      };
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const title = newTitle.trim();
    const description = newDescription.trim();
    const nextOrder =
      treatments.reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;
    const codeLabel = newCode.trim() || `${String(nextOrder).padStart(2, '0')}.`;

    if (title.length < 2 || description.length < 5) {
      setFormError(t.portal.treatmentValidationError);
      return;
    }

    setAdding(true);
    try {
      const res = await fetch('/api/doctor/treatments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Clinic-Session': sessionToken,
        },
        body: JSON.stringify({
          sortOrder: nextOrder,
          codeLabel,
          title,
          duration: '',
          description,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const payload = await parseTreatmentsResponse(res);
      if (!res.ok || !payload.treatments) {
        setFormError(
          payload.error || `${t.portal.treatmentSaveError} (HTTP ${res.status})`,
        );
        return;
      }
      onTreatmentsUpdated(payload.treatments);
      setNewCode('');
      setNewTitle('');
      setNewDescription('');
      setFormSuccess(t.portal.treatmentAdded);
      setTimeout(() => setFormSuccess(null), 3000);
    } catch {
      setFormError(t.portal.treatmentSaveError);
    } finally {
      setAdding(false);
    }
  }

  async function handleSave(item: TreatmentItemRecord) {
    const draft = getDraft(item);
    setRowErrors((prev) => ({ ...prev, [item.id]: undefined }));

    if (draft.title.trim().length < 2 || draft.description.trim().length < 5) {
      setRowErrors((prev) => ({
        ...prev,
        [item.id]: t.portal.treatmentValidationError,
      }));
      return;
    }

    setSavingId(item.id);
    try {
      const res = await fetch(
        `/api/doctor/treatments/${encodeURIComponent(item.id)}/update`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Clinic-Session': sessionToken,
          },
          body: JSON.stringify({
            sortOrder: Number.isFinite(draft.sortOrder) ? draft.sortOrder : item.sortOrder,
            codeLabel: draft.codeLabel.trim(),
            title: draft.title.trim(),
            duration: item.duration || '',
            description: draft.description.trim(),
          }),
        },
      );
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const payload = await parseTreatmentsResponse(res);
      if (!res.ok || !payload.treatments) {
        setRowErrors((prev) => ({
          ...prev,
          [item.id]:
            payload.error || `${t.portal.treatmentSaveError} (HTTP ${res.status})`,
        }));
        return;
      }
      onTreatmentsUpdated(payload.treatments);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      setSavedId(item.id);
      setTimeout(() => setSavedId((curr) => (curr === item.id ? null : curr)), 2500);
    } catch {
      setRowErrors((prev) => ({
        ...prev,
        [item.id]: t.portal.treatmentSaveError,
      }));
    } finally {
      setSavingId((curr) => (curr === item.id ? null : curr));
    }
  }

  async function handleDelete(id: string) {
    setRowErrors((prev) => ({ ...prev, [id]: undefined }));
    try {
      const res = await fetch(
        `/api/doctor/treatments/${encodeURIComponent(id)}/delete`,
        {
          method: 'POST',
          headers: { 'X-Clinic-Session': sessionToken },
        },
      );
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const payload = await parseTreatmentsResponse(res);
      if (!res.ok || !payload.treatments) {
        setRowErrors((prev) => ({
          ...prev,
          [id]: payload.error || `${t.portal.treatmentSaveError} (HTTP ${res.status})`,
        }));
        return;
      }
      onTreatmentsUpdated(payload.treatments);
    } catch {
      setRowErrors((prev) => ({ ...prev, [id]: t.portal.treatmentSaveError }));
    }
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4 max-w-4xl"
      >
        <div>
          <h3 className="text-lg font-semibold text-slate-900">{t.portal.treatmentsHeading}</h3>
          <p className="mt-1 text-xs text-slate-600">{t.portal.treatmentsSubheading}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="newTreatCode" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.portal.treatmentCodeLabel}
            </label>
            <input
              id="newTreatCode"
              type="text"
              maxLength={12}
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder={`${String(treatments.length + 1).padStart(2, '0')}.`}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
            />
          </div>
          <div className="sm:col-span-10">
            <label htmlFor="newTreatTitle" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.portal.treatmentTitleLabel}
            </label>
            <input
              id="newTreatTitle"
              type="text"
              required
              maxLength={120}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={t.portal.treatmentTitlePlaceholder}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="newTreatDesc" className="block text-xs font-semibold text-slate-700 mb-1">
            {t.portal.treatmentDescriptionLabel}
          </label>
          <textarea
            id="newTreatDesc"
            rows={2}
            required
            maxLength={600}
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder={t.portal.treatmentDescriptionPlaceholder}
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
          />
        </div>

        {formError && (
          <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {formError}
          </p>
        )}
        {formSuccess && (
          <p className="text-xs font-medium text-[#0F5C54] bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
            {formSuccess}
          </p>
        )}

        <button
          type="submit"
          disabled={adding}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{adding ? t.portal.addingTreatment : t.portal.addTreatmentButton}</span>
        </button>
      </form>

      <div className="grid grid-cols-1 gap-4 max-w-4xl">
        {treatments.map((item) => {
          const draft = getDraft(item);
          return (
            <article
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.portal.treatmentOrderLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={draft.sortOrder}
                    onChange={(e) =>
                      updateDraft(item, { sortOrder: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.portal.treatmentCodeLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    value={draft.codeLabel}
                    onChange={(e) => updateDraft(item, { codeLabel: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                  />
                </div>
                <div className="sm:col-span-8">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.portal.treatmentTitleLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={draft.title}
                    onChange={(e) => updateDraft(item, { title: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.treatmentDescriptionLabel}
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={draft.description}
                  onChange={(e) => updateDraft(item, { description: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>

              {rowErrors[item.id] && (
                <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {rowErrors[item.id]}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={savingId === item.id}
                  onClick={() => void handleSave(item)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F5C54] text-white text-xs font-medium rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savedId === item.id ? t.portal.saved : t.portal.saveChanges}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.portal.deleteTreatmentButton}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
