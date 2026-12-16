/**
 * Diálogo de consentimento contextual (RN-001, Plano Mestre §6.2–6.3).
 * Nada pré-marcado; Esc ou "Cancelar" recusam; o foco volta para onde estava.
 */
export interface ConsentDetails {
  title: string;
  /** O que será enviado. */
  data: string;
  recipient: string;
  purpose: string;
  extra?: string;
}

export function askConsent(dialog: HTMLDialogElement, d: ConsentDetails): Promise<boolean> {
  const previous = document.activeElement as HTMLElement | null;
  const title = dialog.querySelector('#consent-title')!;
  const body = dialog.querySelector('#consent-body')!;
  const yes = dialog.querySelector<HTMLButtonElement>('#consent-yes')!;
  const no = dialog.querySelector<HTMLButtonElement>('#consent-no')!;

  title.textContent = d.title;
  body.replaceChildren();
  const dl = document.createElement('dl');
  dl.className = 'kv';
  for (const [k, v] of [
    ['O que será enviado', d.data],
    ['Para quem', d.recipient],
    ['Finalidade', d.purpose],
    ['Retenção', 'Definida pela política do provedor; o Videle não controla o que o provedor guarda.'],
  ]) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.append(dt, dd);
  }
  body.append(dl);
  const p = document.createElement('p');
  p.textContent =
    (d.extra ? `${d.extra} ` : '') +
    'No nível gratuito do Gemini, o Google pode usar o conteúdo para melhorar produtos. Você pode cancelar e usar apenas recursos locais.';
  body.append(p);

  return new Promise((resolve) => {
    const finish = (ok: boolean) => {
      yes.removeEventListener('click', onYes);
      no.removeEventListener('click', onNo);
      dialog.removeEventListener('cancel', onCancel);
      dialog.close();
      previous?.focus();
      resolve(ok);
    };
    const onYes = () => finish(true);
    const onNo = () => finish(false);
    const onCancel = (e: Event) => {
      e.preventDefault();
      finish(false);
    };
    yes.addEventListener('click', onYes);
    no.addEventListener('click', onNo);
    dialog.addEventListener('cancel', onCancel);
    dialog.showModal();
    no.focus();
  });
}
