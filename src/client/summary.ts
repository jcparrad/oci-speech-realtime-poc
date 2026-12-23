import { summaryLimits, type SummaryCatalog } from '../shared/summary.ts';

type Source = { text: string; state: 'empty' | 'waiting' | 'ready' | 'partial' | 'interrupted' };

export function summaryPanel(source: () => Source) {
  const familySelect = document.querySelector<HTMLSelectElement>('#summary-family')!;
  const modelSelect = document.querySelector<HTMLSelectElement>('#summary-model')!;
  const button = document.querySelector<HTMLButtonElement>('#generate-summary')!;
  const availability = document.querySelector<HTMLElement>('#summary-availability')!;
  const notice = document.querySelector<HTMLElement>('#summary-notice')!;
  const stateMessage = document.querySelector<HTMLElement>('#summary-status')!;
  const result = document.querySelector<HTMLElement>('#summary-result')!;
  const draft = document.querySelector<HTMLElement>('#summary-draft')!;
  const usedModel = document.querySelector<HTMLElement>('#summary-used-model')!;
  let catalog: SummaryCatalog | undefined;
  let request: AbortController | undefined;
  const family = () => catalog?.families.find(item => item.id === familySelect.value);
  const model = () => family()?.models.find(item => item.id === modelSelect.value);

  function setStatus(message: string, error = false) {
    stateMessage.textContent = message;
    stateMessage.dataset.error = String(error);
  }

  function update() {
    const { text, state } = source();
    const selected = model();
    familySelect.disabled = !catalog || Boolean(request);
    modelSelect.disabled = !family() || Boolean(request);
    const usable = state === 'ready' || state === 'partial';
    button.disabled = !selected || Boolean(request) || !text ||
      text.length > summaryLimits.textLength || !usable;
    button.textContent = request ? 'Generando…' : 'Generar resumen';
    const sourceHint = state === 'interrupted' ? 'El audio se interrumpió. Usa «Limpiar» antes de repetir el dictado.'
      : state === 'waiting' ? 'El resumen estará disponible al terminar el dictado.'
      : text.length > summaryLimits.textLength ? 'La declaración supera el límite de texto para resumir.'
      : state === 'partial' ? (text ? 'El resumen usará solo el texto confirmado. El fragmento en gris quedará fuera.'
        : 'Solo quedó texto provisional. Usa «Limpiar» y repite el dictado para generar un resumen.')
      : '';
    const hint = catalog ? sourceHint : 'Resumen no habilitado en esta instalación.';
    if (availability.textContent !== hint) availability.textContent = hint;
  }

  function renderModels(suggested?: string) {
    const current = family();
    const models = current?.models ?? [];
    modelSelect.replaceChildren(...models.map(item => new Option(item.label, item.id)));
    const selected = models.find(item => item.id === suggested) ?? models[0];
    if (selected) modelSelect.value = selected.id;
    notice.textContent = current ? (current.processor === 'OCI'
      ? 'Al generar, el texto final se envía a OCI Generative AI. Usa un relato ficticio.'
      : `Al generar, OCI Generative AI envía el texto final a ${current.processor} para procesarlo. Usa un relato ficticio.`) : '';
    update();
  }

  function configure(value?: SummaryCatalog) {
    const families = (value?.families ?? []).map(item => ({
      ...item, models: item.models.filter(model => !model.unavailable),
    })).filter(item => item.models.length > 0);
    catalog = value && families.length ? { families, suggestedModel: value.suggestedModel } : undefined;
    familySelect.replaceChildren(...families.map(item => new Option(item.label, item.id)));
    const preferred = families.find(item => item.models.some(model => model.id === value?.suggestedModel)) ?? families[0];
    if (preferred) familySelect.value = preferred.id;
    renderModels(value?.suggestedModel);
  }

  function reset() {
    request?.abort();
    request = undefined;
    result.hidden = true;
    draft.textContent = '';
    usedModel.textContent = '';
    setStatus('');
    update();
  }

  familySelect.addEventListener('change', () => renderModels());
  modelSelect.addEventListener('change', update);
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    const selected = model();
    if (!selected) return;
    const { text } = source();
    const active = new AbortController();
    request = active;
    const timer = setTimeout(() => active.abort(), summaryLimits.timeoutMs + 5000);
    setStatus(`Generando con ${selected.label}…`);
    update();
    try {
      const response = await fetch('/api/summary', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Speech-PoC': '1' },
        body: JSON.stringify({ modelId: selected.id, text }), signal: active.signal,
      });
      const payload = await response.json();
      if (!response.ok) {
        const reason = typeof payload.error === 'string' ? payload.error : 'No se pudo generar el resumen.';
        const reference = typeof payload.reference === 'string' ? ` Referencia ${payload.reference}.` : '';
        throw new Error(reason + reference);
      }
      if (payload.modelId !== selected.id || typeof payload.summary !== 'string' || !payload.summary.trim()) {
        throw new Error('La respuesta del resumen está incompleta.');
      }
      if (request !== active) return;
      draft.textContent = payload.summary;
      usedModel.textContent = selected.label;
      result.hidden = false;
      setStatus('Borrador disponible.');
    } catch (error) {
      if (request !== active) return;
      setStatus(active.signal.aborted ? 'Se agotó el tiempo de espera. Puedes reintentar.'
        : error instanceof Error && error.name !== 'TypeError' ? error.message : 'No se pudo conectar con el servidor. Puedes reintentar.', true);
    } finally {
      clearTimeout(timer);
      if (request === active) { request = undefined; update(); }
    }
  });
  return { configure, reset, update };
}
