import { useState, type FormEvent } from 'react';
import { PRIORITIES, type Priority } from '../requests';
import type { NewRequest } from '../requestsApi';

interface Props {
  onCreate: (input: NewRequest) => Promise<void>;
}

export function NewRequestForm({ onCreate }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreate({ title: title.trim(), description: description.trim(), priority });
      setTitle('');
      setDescription('');
      setPriority('Medium');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card new-request" onSubmit={handleSubmit}>
      <h2>New request</h2>
      <label>
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} required />
      </label>
      <label>
        Description
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
      </label>
      <label>
        Priority
        <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
          {PRIORITIES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={saving || !title.trim()}>
        {saving ? 'Saving…' : 'Add request'}
      </button>
    </form>
  );
}
