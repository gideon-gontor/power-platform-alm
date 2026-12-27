import { nextStatus, type RequestItem, type Status } from '../requests';

interface Props {
  requests: RequestItem[];
  savingId: string | null;
  onAdvance: (request: RequestItem, status: Status) => void;
}

function badgeClass(value: string) {
  return `badge badge-${value.toLowerCase().replace(' ', '-')}`;
}

export function RequestList({ requests, savingId, onAdvance }: Props) {
  if (requests.length === 0) {
    return <p className="empty">No requests match this filter.</p>;
  }

  return (
    <table className="requests">
      <thead>
        <tr>
          <th>Title</th>
          <th>Status</th>
          <th>Priority</th>
          <th>Assigned to</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {requests.map((request) => {
          const next = nextStatus(request.status);
          return (
            <tr key={request.id}>
              <td>
                <strong>{request.title}</strong>
                {request.description && <div className="description">{request.description}</div>}
              </td>
              <td>
                <span className={badgeClass(request.status)}>{request.status}</span>
              </td>
              <td>
                <span className={badgeClass(request.priority)}>{request.priority}</span>
              </td>
              <td>{request.assignedTo || <span className="muted">Unassigned</span>}</td>
              <td className="actions">
                {next && (
                  <button
                    type="button"
                    disabled={savingId === request.id}
                    onClick={() => onAdvance(request, next)}
                  >
                    {savingId === request.id ? 'Saving…' : `Move to ${next}`}
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
