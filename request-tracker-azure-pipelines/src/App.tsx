import { useEffect, useState } from 'react';
import './App.css';
import { NewRequestForm } from './components/NewRequestForm';
import { RequestList } from './components/RequestList';
import {
  STATUSES,
  countHighPriority,
  countOpen,
  sortByPriority,
  type RequestItem,
  type Status,
} from './requests';
import { createRequest, loadRequests, updateStatus, type NewRequest } from './requestsApi';

type Filter = 'All' | Status;
const FILTERS: Filter[] = ['All', ...STATUSES];

function App() {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('All');
  const [savingId, setSavingId] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRequests(await loadRequests());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Load the requests from SharePoint once, when the app opens.
    loadRequests()
      .then(setRequests)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleCreate(input: NewRequest) {
    setError(null);
    try {
      const created = await createRequest(input);
      setRequests((current) => [created, ...current]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleAdvance(request: RequestItem, status: Status) {
    setSavingId(request.id);
    setError(null);
    try {
      const updated = await updateStatus(request.id, status);
      setRequests((current) => current.map((r) => (r.id === updated.id ? updated : r)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingId(null);
    }
  }

  const visible = sortByPriority(
    filter === 'All' ? requests : requests.filter((r) => r.status === filter),
  );
  const openCount = countOpen(requests);
  const highCount = countHighPriority(requests);

  return (
    <main className="app">
      <header>
        <h1>
          Request Tracker <span className="open-count">{openCount} open</span>{' '}
          {highCount > 0 && <span className="high-count">{highCount} high priority</span>}
        </h1>
        <p className="muted">Requests are stored in the SharePoint Requests list.</p>
      </header>

      {error && (
        <div className="error" role="alert">
          {error}{' '}
          <button type="button" onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      )}

      <NewRequestForm onCreate={handleCreate} />

      <section className="card">
        <div className="toolbar">
          <h2>Requests</h2>
          <div className="filters" role="group" aria-label="Filter by status">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                className={f === filter ? 'active' : ''}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <p className="empty">Loading requests…</p>
        ) : (
          <RequestList requests={visible} savingId={savingId} onAdvance={handleAdvance} />
        )}
      </section>
    </main>
  );
}

export default App;
