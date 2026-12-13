import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { combineAgendaTime, splitAgendaTime } from '../agenda/utils/agendaTime.js';

const fields = [
  ['quiet_start', 'Início'],
  ['quiet_end', 'Fim'],
];

export default function QuietHoursPicker({ values, editing, onEdit, onChange }) {
  const editorId = useId();
  const triggers = useRef({});

  function close() {
    onEdit(null);
    triggers.current[editing]?.focus();
  }

  return <div className="smart-quiet-times">
    {fields.map(([field, label]) => <button key={field} type="button" className="btn btn-secondary"
      ref={button => { triggers.current[field] = button; }}
      aria-label={label + ' do silêncio, ' + values[field].slice(0, 5)}
      aria-expanded={editing === field} aria-controls={editing === field ? editorId : undefined}
      data-quiet-field={field}
      onClick={() => editing === field ? close() : onEdit(field)}>
      <span>{label}</span>
      <span className="smart-quiet-time-value">{values[field].slice(0, 5)} <Clock size={16} aria-hidden="true" /></span>
    </button>)}
    {editing && <QuietTimeEditor key={editing} id={editorId}
      label={fields.find(([field]) => field === editing)[1] + ' do silêncio'}
      time={values[editing].slice(0, 5)} onCancel={close}
      onConfirm={time => { onChange(editing, time); close(); }} />}
  </div>;
}

function QuietTimeEditor({ id, label, time, onCancel, onConfirm }) {
  const [draft, setDraft] = useState(() => splitAgendaTime(time));
  const editor = useRef(null);
  const firstInput = useRef(null);
  const validPart = (value, max) => /^\d{1,2}$/.test(value) && Number(value) <= max;
  const validHour = validPart(draft.hour, 23);
  const validMinute = validPart(draft.minute, 59);
  const selected = validHour && validMinute
    ? combineAgendaTime(draft.hour.padStart(2, '0'), draft.minute.padStart(2, '0'))
    : '';
  const feedbackId = id + '-feedback';

  useLayoutEffect(() => {
    const element = editor.current;
    const overlay = element.closest('.smart-notifications-overlay');
    const viewport = window.visualViewport;
    let frame;

    function fitEditor() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const keyboardViewport = viewport?.scale === 1 && viewport.height < window.innerHeight - 1;
        if (keyboardViewport) {
          overlay?.style.setProperty('--quiet-visual-height', viewport.height + 'px');
          overlay?.style.setProperty('--quiet-visual-top', viewport.offsetTop + 'px');
        } else {
          overlay?.style.removeProperty('--quiet-visual-height');
          overlay?.style.removeProperty('--quiet-visual-top');
        }
        element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    }

    firstInput.current.focus({ preventScroll: true });
    fitEditor();
    viewport?.addEventListener('resize', fitEditor);
    viewport?.addEventListener('scroll', fitEditor);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', fitEditor);
      viewport?.removeEventListener('scroll', fitEditor);
      overlay?.style.removeProperty('--quiet-visual-height');
      overlay?.style.removeProperty('--quiet-visual-top');
    };
  }, []);

  return <div ref={editor} id={id} className="smart-quiet-time-editor" role="group" aria-label={label}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      } else if (event.key === 'Enter' && event.target.tagName === 'INPUT') {
        event.preventDefault();
        if (selected) onConfirm(selected);
      }
    }}>
    <div className="smart-quiet-time-inputs">
      <label>Horas
        <input ref={firstInput} type="number" inputMode="numeric" min="0" max="23" step="1"
          value={draft.hour} aria-invalid={!validHour} aria-describedby={feedbackId}
          onChange={event => {
            const hour = event.target.value;
            setDraft(previous => ({ ...previous, hour }));
          }} />
      </label>
      <label>Minutos
        <input type="number" inputMode="numeric" min="0" max="59" step="1"
          value={draft.minute} aria-invalid={!validMinute} aria-describedby={feedbackId}
          onChange={event => {
            const minute = event.target.value;
            setDraft(previous => ({ ...previous, minute }));
          }} />
      </label>
    </div>
    <p id={feedbackId} aria-live="polite">{selected ? 'Formato de 24 horas.' : 'Informe horas de 00 a 23 e minutos de 00 a 59.'}</p>
    <div className="smart-quiet-time-actions">
      <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancelar</button>
      <button type="button" className="btn btn-primary" disabled={!selected} onClick={() => onConfirm(selected)}>Definir</button>
    </div>
  </div>;
}
