import { useEffect, useMemo, useState } from 'react';
import { MessageSquareText, Plus, RefreshCw, Users, X } from 'lucide-react';
import useSociety from '../../../app/store/useSociety';
import useFetch from '../../../utils/useFetch';
import { getErrorMessage } from '../../../lib/axios';
import Alert from '../../../components/ui/Alert';
import SocietyIdPrompt from '../../../components/ui/SocietyIdPrompt';
import * as procurementApi from '../api/procurement.api';

const localDateTime = (date) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};
const dateTime = (value) => value ? new Date(value).toLocaleString() : 'â€”';
const statusLabel = (poll) => poll.display_status || poll.status;
const STATUS_OPTIONS = [
  ['CLOSED', 'Close poll'], ['APPROVED', 'Approve purchase'],
  ['NOT_PROCEEDING', 'Not proceeding'], ['COMPLETED', 'Mark completed'], ['CANCELLED', 'Cancel poll'],
];

export default function BulkPurchasingPage() {
  const { societyId } = useSociety();
  const { data, loading, error, reload } = useFetch(
    () => societyId ? procurementApi.listBulkPurchasePolls() : Promise.resolve(null),
    [societyId],
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [poll, setPoll] = useState(null);
  const [pollLoading, setPollLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState(() => {
    const start = new Date(Date.now() + 60 * 60 * 1000);
    const end = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return { title: '', description: '', estimatedUnitPrice: '', minimumOrderQuantity: '', votingStartsAt: localDateTime(start), votingEndsAt: localDateTime(end) };
  });
  const rows = useMemo(() => Array.isArray(data) ? data : [], [data]);
  const availableStatuses = poll?.status === 'APPROVED'
    ? STATUS_OPTIONS.filter(([status]) => status === 'COMPLETED')
    : poll?.status === 'CLOSED'
      ? STATUS_OPTIONS.filter(([status]) => ['APPROVED', 'NOT_PROCEEDING', 'CANCELLED'].includes(status))
      : poll?.status === 'PUBLISHED'
        ? STATUS_OPTIONS.filter(([status]) => status !== 'COMPLETED')
        : [];

  useEffect(() => {
    let active = true;
    if (!selectedId) { setPoll(null); return undefined; }
    setPollLoading(true);
    procurementApi.getBulkPurchasePoll(selectedId)
      .then((result) => { if (active) setPoll(result); })
      .catch((err) => { if (active) setFormError(getErrorMessage(err)); })
      .finally(() => { if (active) setPollLoading(false); });
    return () => { active = false; };
  }, [selectedId]);

  useEffect(() => {
    if (!createOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape' && !saving) setCreateOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [createOpen, saving]);

  const createPoll = async (event) => {
    event.preventDefault();
    setSaving(true); setFormError(''); setMessage('');
    try {
      await procurementApi.createBulkPurchasePoll({
        ...form,
        estimatedUnitPrice: form.estimatedUnitPrice || null,
        minimumOrderQuantity: form.minimumOrderQuantity || null,
        votingStartsAt: new Date(form.votingStartsAt).toISOString(),
        votingEndsAt: new Date(form.votingEndsAt).toISOString(),
      });
      setCreateOpen(false);
      setForm((current) => ({ ...current, title: '', description: '', estimatedUnitPrice: '', minimumOrderQuantity: '' }));
      setMessage('Poll published. Residents in this society have been notified.');
      await reload();
    } catch (err) { setFormError(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const changeStatus = async (status) => {
    if (!poll) return;
    setSaving(true); setFormError('');
    try {
      const updated = await procurementApi.updateBulkPurchasePollStatus(poll.id, status);
      setPoll((current) => ({ ...current, ...updated }));
      setMessage(`Poll status changed to ${status.replaceAll('_', ' ').toLowerCase()}.`);
      await reload();
    } catch (err) { setFormError(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  if (!societyId) return <section className="society-dashboard purchase-orders-page"><header className="society-heading"><div><div className="society-eyebrow"><span className="society-eyebrow-dot" /> PROCUREMENT</div><h1>Bulk Purchasing</h1><p>Publish a proposal and collect residentsâ€™ feedback.</p></div></header><SocietyIdPrompt /></section>;

  return (
    <section className="society-dashboard purchase-orders-page">
      <header className="society-heading">
        <div><div className="society-eyebrow"><span className="society-eyebrow-dot" /> PROCUREMENT</div><h1>Bulk Purchasing</h1><p>Publish a bulk purchase poll and review resident interest and suggestions.</p></div>
        <div className="purchase-orders-actions"><button type="button" className="society-workflow-action" onClick={reload} disabled={loading}><RefreshCw size={16} /> Refresh</button><button type="button" className="society-add-button" onClick={() => { setCreateOpen((open) => !open); setFormError(''); }}><Plus size={16} /> New poll</button></div>
      </header>
      {message && <Alert variant="success">{message}</Alert>}
      {formError && !createOpen && <Alert>{formError}</Alert>}

      {createOpen && <div className="society-modal-layer" onMouseDown={(event) => event.target === event.currentTarget && !saving && setCreateOpen(false)}>
        <section className="society-form-modal bulk-purchase-modal" role="dialog" aria-modal="true" aria-labelledby="bulk-purchase-form-title">
        <div className="society-form-header"><div><span className="society-eyebrow">PROCUREMENT</span><h2 id="bulk-purchase-form-title">New bulk purchase poll</h2><p>Residents can vote and leave an optional opinion while voting is open.</p></div><button type="button" className="modal-close-btn" onClick={() => setCreateOpen(false)} disabled={saving} aria-label="Close form"><X size={18} /></button></div>
        <form className="bulk-purchase-form" onSubmit={createPoll}>
          <div className="society-form-body bulk-purchase-modal-body">
          {formError && <Alert>{formError}</Alert>}
          <label className="form-field"><span>Product or poll title</span><input className="input" required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Bulk purchase of water purifiers" /></label>
          <label className="form-field"><span>Details</span><textarea className="input" required maxLength={4000} rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe the product, supplier, quality, or proposal for residents." /></label>
          <div className="bulk-purchase-form-grid">
            <label className="form-field"><span>Estimated unit price (â‚¹, optional)</span><input className="input" type="number" min="0" step="0.01" value={form.estimatedUnitPrice} onChange={(e) => setForm({ ...form, estimatedUnitPrice: e.target.value })} /></label>
            <label className="form-field"><span>Minimum order quantity (optional)</span><input className="input" type="number" min="1" step="1" value={form.minimumOrderQuantity} onChange={(e) => setForm({ ...form, minimumOrderQuantity: e.target.value })} /></label>
            <label className="form-field"><span>Voting opens</span><input className="input" type="datetime-local" required value={form.votingStartsAt} onChange={(e) => setForm({ ...form, votingStartsAt: e.target.value })} /></label>
            <label className="form-field"><span>Voting closes</span><input className="input" type="datetime-local" required min={form.votingStartsAt} value={form.votingEndsAt} onChange={(e) => setForm({ ...form, votingEndsAt: e.target.value })} /></label>
          </div>
          </div>
          <footer className="society-form-footer"><button type="button" className="society-workflow-action" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</button><button type="submit" className="society-add-button" disabled={saving}>{saving ? 'Publishingâ€¦' : 'Publish poll'}</button></footer>
        </form>
        </section>
      </div>}

      <section className="society-list-panel purchase-orders-panel">
        <div className="society-list-heading"><div><h2>Bulk purchase polls</h2><p>Review participation, close voting, and record the purchase decision.</p></div><span className="society-count">{loading ? 'Loading' : `${rows.length} polls`}</span></div>
        {error && !data ? <Alert>{getErrorMessage(error)} <button type="button" className="society-workflow-action" onClick={reload}>Try again</button></Alert> : rows.length === 0 && !loading ? <div className="purchase-orders-empty"><MessageSquareText size={22} /><strong>No polls yet</strong><span>Create a poll to ask residents about a proposed bulk purchase.</span></div> : <div className="society-table-wrap bulk-purchase-table-wrap">
          <table className="society-table bulk-purchase-table"><thead><tr><th>Product / Poll</th><th>Voting period</th><th>Interested</th><th>Not interested</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {rows.map((item) => <tr key={item.id} className={selectedId === item.id ? 'is-selected' : ''}><td className="bulk-purchase-table-details">
            <button type="button" className="bulk-purchase-row-main" onClick={() => { setSelectedId(selectedId === item.id ? '' : item.id); setMessage(''); setFormError(''); }}>
              <span className="bulk-purchase-row-title">{item.title}</span><span>{item.description}</span><small>{dateTime(item.voting_starts_at)} â€“ {dateTime(item.voting_ends_at)}</small>
            </button></td>
            <td className="bulk-purchase-table-period"><span>{dateTime(item.voting_starts_at)}</span><span>{dateTime(item.voting_ends_at)}</span></td>
            <td className="bulk-purchase-table-count">{item.interested_count || 0}</td>
            <td className="bulk-purchase-table-count">{item.not_interested_count || 0}</td>
            <td><span className={`bulk-purchase-status status-${String(statusLabel(item)).toLowerCase()}`}>{String(statusLabel(item)).replaceAll('_', ' ')}</span></td>
            <td><button type="button" className="society-workflow-action" onClick={() => { setSelectedId(item.id); setMessage(''); setFormError(''); }}><Users size={15} /> Responses</button></td>
          </tr>)}
          </tbody></table>
        </div>}
      </section>

      {selectedId && <section className="society-list-panel purchase-orders-panel bulk-purchase-responses">
        <div className="society-list-heading"><div><h2>{poll?.title || 'Poll responses'}</h2><p>{pollLoading ? 'Loading resident responsesâ€¦' : `${poll?.response_count || 0} resident responses`}</p></div><button type="button" className="society-workflow-action" onClick={() => setSelectedId('')}><X size={15} /> Close</button></div>
        {poll && <>
          <div className="bulk-purchase-summary"><span className="bulk-purchase-vote-tab is-interested"><b>{poll.interested_count || 0}</b> interested</span><span className="bulk-purchase-vote-tab is-not-interested"><b>{poll.not_interested_count || 0}</b> not interested</span><span>Status: <b className={`bulk-purchase-status status-${String(statusLabel(poll)).toLowerCase()}`}>{String(statusLabel(poll)).replaceAll('_', ' ')}</b></span></div>
          {availableStatuses.length > 0 ? <div className="purchase-orders-actions bulk-purchase-status-actions">{availableStatuses.map(([status, label]) => <button key={status} type="button" className="society-workflow-action" disabled={saving} onClick={() => changeStatus(status)}>{label}</button>)}</div> : null}
          {(poll.responses || []).length === 0 ? <div className="purchase-orders-empty"><span>No residents have responded yet.</span></div> : <div className="society-table-wrap bulk-purchase-response-table-wrap"><table className="society-table bulk-purchase-response-table">
            <thead><tr><th>Resident</th><th>Contact</th><th>Response</th><th>Opinion</th></tr></thead>
            <tbody>{poll.responses.map((response) => <tr key={response.id}>
              <td className="bulk-purchase-resident-name">{response.resident_name || 'Resident'}</td>
              <td className="bulk-purchase-contact"><span>{response.email || '—'}</span>{response.mobile && <span>{response.mobile}</span>}</td>
              <td><span className={`bulk-purchase-choice choice-${String(response.choice).toLowerCase()}`}>{response.choice === 'INTERESTED' ? 'Interested' : 'Not interested'}</span></td>
              <td className="bulk-purchase-opinion">{response.opinion || 'No opinion added.'}</td>
            </tr>)}</tbody>
          </table></div>}
        </>}
      </section>}
    </section>
  );
}
