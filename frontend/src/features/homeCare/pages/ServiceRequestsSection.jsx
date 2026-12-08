import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, RefreshCw, Search, X } from 'lucide-react';
import Alert from '../../../components/ui/Alert';
import * as homeCareApi from '../api/homeCare.api';

const EMPTY_FILTERS={requestId:'',resident:'',societyUnit:'',package:'',service:'',status:'',fromDate:'',toDate:''};
const title=(value)=>String(value||'').replaceAll('_',' ').toLowerCase().replace(/\b\w/g,(letter)=>letter.toUpperCase());
const date=(value)=>value?new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}):'—';
const dateOnly=(value)=>{if(!value)return '—';const day=String(value).slice(0,10);const parsed=new Date(`${day}T00:00:00`);return Number.isNaN(parsed.getTime())?'—':parsed.toLocaleDateString('en-IN');};
const errorMessage=(error)=>error?.response?.data?.message||error?.message||'Could not load Home Care service requests.';

export default function ServiceRequestsSection({canUpdate}){
  const [filters,setFilters]=useState(EMPTY_FILTERS);
  const [appliedFilters,setAppliedFilters]=useState(EMPTY_FILTERS);
  const [rows,setRows]=useState([]);
  const [pagination,setPagination]=useState({page:1,pageSize:20,total:0,totalPages:0});
  const [page,setPage]=useState(1);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [selected,setSelected]=useState(null);
  const [history,setHistory]=useState([]);
  const [detailLoading,setDetailLoading]=useState(false);
  const [detailError,setDetailError]=useState('');
  const [nextStatus,setNextStatus]=useState('');
  const [statusMode,setStatusMode]=useState(false);
  const [rejectionReason,setRejectionReason]=useState('');
  const [saving,setSaving]=useState(false);
  const [assignableStaff,setAssignableStaff]=useState([]);
  const [assignedStaffId,setAssignedStaffId]=useState('');
  const [assignmentNotes,setAssignmentNotes]=useState('');
  const [scheduledVisitAt,setScheduledVisitAt]=useState('');

  const load=useCallback(async(currentPage=page,currentFilters=appliedFilters)=>{
    setLoading(true);setError('');setNotice('');
    try{
      const result=await homeCareApi.listServiceRequests({...currentFilters,page:currentPage,pageSize:20});
      setRows(result.rows||[]);setPagination(result.pagination||{page:currentPage,pageSize:20,total:0,totalPages:0});
    }catch(e){setError(errorMessage(e));setRows([]);}
    finally{setLoading(false);}
  },[appliedFilters,page]);

  useEffect(()=>{load(page,appliedFilters);},[load,page,appliedFilters]);
  useEffect(()=>{const refresh=()=>load(page,appliedFilters);window.addEventListener('home-care-service-requests-refresh',refresh);return()=>window.removeEventListener('home-care-service-requests-refresh',refresh);},[load,page,appliedFilters]);

  const applyFilters=(event)=>{event.preventDefault();setPage(1);setAppliedFilters({...filters});};
  const resetFilters=()=>{setFilters(EMPTY_FILTERS);setPage(1);setAppliedFilters(EMPTY_FILTERS);};

  const openDetails=async(row,openStatus=false)=>{
    setSelected(row);setHistory([]);setDetailError('');setNextStatus('');setRejectionReason('');setStatusMode(openStatus);setDetailLoading(true);
    try{
      const [detail,trail]=await Promise.all([homeCareApi.getServiceRequest(row.id),homeCareApi.getServiceRequestHistory(row.id)]);
      setSelected(detail);setHistory(trail||[]);
      if(canUpdate&&['ACCEPTED','ASSIGNED'].includes(detail.status)){
        const people=await homeCareApi.listAssignableStaff();
        setAssignableStaff(people||[]);setAssignedStaffId(detail.assigned_staff_id||'');
        setAssignmentNotes(detail.assignment_notes||'');
        setScheduledVisitAt(detail.scheduled_visit_at?new Date(detail.scheduled_visit_at).toISOString().slice(0,16):'');
      }
    }catch(e){setDetailError(errorMessage(e));}
    finally{setDetailLoading(false);}
  };

  const updateStatus=async()=>{
    if(!selected||!['ACCEPTED','REJECTED'].includes(nextStatus))return;
    const reason=rejectionReason.trim();
    if(nextStatus==='REJECTED'&&!reason){setDetailError('Enter a rejection reason before continuing.');return;}
    if(nextStatus==='REJECTED'&&!window.confirm('Reject this Home Care request? The resident will be able to see the reason.'))return;
    setSaving(true);setDetailError('');
    try{
      const updated=await homeCareApi.updateServiceRequestStatus(selected.id,{status:nextStatus,rejectionReason:reason});
      setSelected(updated);setNextStatus('');setRejectionReason('');
      setNotice(`Request ${updated.reference} was ${updated.status.toLowerCase()}.`);
      const trail=await homeCareApi.getServiceRequestHistory(updated.id);setHistory(trail||[]);
      await load(page,appliedFilters);
    }catch(e){setDetailError(errorMessage(e));}
    finally{setSaving(false);}
  };

  const assignRequest=async()=>{
    if(!selected||!assignedStaffId)return;
    setSaving(true);setDetailError('');
    try{
      const updated=await homeCareApi.assignServiceRequest(selected.id,{staffId:assignedStaffId,assignmentNotes,scheduledVisitAt:scheduledVisitAt?new Date(scheduledVisitAt).toISOString():null});
      setSelected(updated);setNotice(`Request ${updated.reference} assigned to ${updated.assigned_staff_name||'staff'}.`);
      await load(page,appliedFilters);
    }catch(e){setDetailError(errorMessage(e));}
    finally{setSaving(false);}
  };

  const field=(key,label,type='text',placeholder=label)=> <label className="hc-request-filter" key={key}><span>{label}</span>{type==='select'?<select value={filters[key]} onChange={(e)=>setFilters((old)=>({...old,[key]:e.target.value}))}><option value="">All statuses</option>{['PENDING','ACCEPTED','REJECTED'].map((status)=><option key={status} value={status}>{title(status)}</option>)}</select>:<input type={type} placeholder={placeholder} value={filters[key]} onChange={(e)=>setFilters((old)=>({...old,[key]:e.target.value}))}/>}</label>;

  return <>
    <section className="society-list-panel hc-requests-panel">
      <div className="society-list-heading"><div><h2>Service requests</h2><p>Review resident requests submitted through eligible Home Care plans.</p></div><button type="button" className="society-workflow-action" onClick={()=>load(page,appliedFilters)} disabled={loading}><RefreshCw size={16}/> Refresh</button></div>
      <form className="hc-request-filters" onSubmit={applyFilters}>
        {field('requestId','Request ID','text','Reference or request ID')}
        {field('resident','Resident','text','Name, phone, or email')}
        {field('societyUnit','Society or unit','text','Society, tower, or flat')}
        {field('package','Package')}
        {field('service','Requested service')}
        {field('status','Status','select')}
        {field('fromDate','Request date from','date')}
        {field('toDate','Request date to','date')}
        <div className="hc-request-filter-actions"><button type="submit" className="society-add-button"><Search size={15}/> Search</button><button type="button" className="society-workflow-action" onClick={resetFilters}>Clear</button></div>
      </form>
      {error&&<div className="hc-request-alert"><Alert>{error}</Alert></div>}
      {notice&&<div className="hc-request-alert"><Alert variant="success">{notice}</Alert></div>}
      {loading?<div className="hc-state">Loading service requests…</div>:rows.length?<div className="hc-table-wrap"><table className="hc-table hc-request-table"><thead><tr><th>Request ID</th><th>Resident / contact</th><th>Society / unit</th><th>Package / service</th><th>Request date</th><th>Preferred visit</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map((row)=><tr key={row.id}><td><strong>{row.reference}</strong><small>{row.id}</small></td><td><strong>{row.resident_name}</strong>{row.resident_contact&&<small>{row.resident_contact}</small>}{row.resident_email&&<small>{row.resident_email}</small>}</td><td>{row.society_name}<small>{[row.tower_name,row.unit_number].filter(Boolean).join(' · ')}</small></td><td>{row.package_name}<small>{row.service_name}</small></td><td>{date(row.created_at)}</td><td>{row.preferred_visit_date?dateOnly(row.preferred_visit_date):'—'}{row.preferred_time&&<small>{row.preferred_time}</small>}</td><td><span className={`hc-request-status ${String(row.status).toLowerCase()}`}>{title(row.status)}</span></td><td><div className="hc-request-actions"><button type="button" className="hc-request-view" onClick={()=>openDetails(row,false)}><Eye size={15}/> View</button>{canUpdate&&<button type="button" className="hc-request-change" disabled={row.status!=='PENDING'} onClick={()=>openDetails(row,true)}>Change status</button>}</div></td></tr>)}</tbody></table></div>:<div className="hc-request-empty"><h3>No service requests found.</h3><p>Resident requests will appear here after submission.</p></div>}
      {!loading&&pagination.totalPages>0&&<div className="hc-pagination"><span>{pagination.total} requests · Page {pagination.page} of {pagination.totalPages}</span><button disabled={page<=1} onClick={()=>setPage((n)=>n-1)} aria-label="Previous page"><ChevronLeft size={17}/></button><button disabled={page>=pagination.totalPages} onClick={()=>setPage((n)=>n+1)} aria-label="Next page"><ChevronRight size={17}/></button></div>}
    </section>
    {selected&&<div className="hc-modal-backdrop" onMouseDown={(event)=>event.target===event.currentTarget&&setSelected(null)}><section className="hc-modal hc-detail-modal hc-request-detail" role="dialog" aria-modal="true" aria-labelledby="hc-request-detail-title"><header><div><span className={`hc-request-status ${String(selected.status).toLowerCase()}`}>{title(selected.status)}</span><h2 id="hc-request-detail-title">{selected.reference}</h2><p>{selected.service_name} · {selected.package_name}</p></div><button type="button" aria-label="Close request details" onClick={()=>setSelected(null)}><X size={20}/></button></header><div className="hc-modal-content">{detailLoading?<div className="hc-state">Loading request details…</div>:<>
      {detailError&&<Alert>{detailError}</Alert>}
      <div className="hc-request-detail-grid"><span>Resident</span><b>{selected.resident_name||'—'}</b><span>Contact</span><b>{selected.resident_contact||'—'}{selected.resident_email?` · ${selected.resident_email}`:''}</b><span>Society</span><b>{selected.society_name||'—'}</b><span>Tower / unit</span><b>{[selected.tower_name,selected.unit_number].filter(Boolean).join(' · ')||'—'}</b><span>Package</span><b>{selected.package_name||'—'}</b><span>Purchase / invoice</span><b>{selected.invoice_number||selected.invoice_id||'—'}</b><span>Payment verification</span><b>{title(selected.payment_status||'UNKNOWN')}</b><span>Package status</span><b>{title(selected.package_status||'UNKNOWN')}</b><span>Requested service</span><b>{selected.service_name||'—'}</b><span>Included entitlement</span><b>{[selected.visit_limit==null?'No fixed visit limit':`${selected.visit_limit} visits`,selected.visit_frequency,selected.entitlement_notes].filter(Boolean).join(' · ')}</b><span>Submitted</span><b>{date(selected.created_at)}</b><span>Preferred visit</span><b>{selected.preferred_visit_date?`${dateOnly(selected.preferred_visit_date)}${selected.preferred_time?` · ${selected.preferred_time}`:''}`:'Not specified'}</b><span>Resident instructions</span><b className="hc-request-description">{selected.description||'—'}</b>{selected.rejection_reason&&<><span>Rejection reason</span><b>{selected.rejection_reason}</b></>}</div>
      <section className="hc-history hc-request-history"><h3>Status history</h3>{history.length?history.map((item)=><article key={item.id}><b>{item.previous_status?`${title(item.previous_status)} → ${title(item.new_status)}`:title(item.new_status)}</b><span>{[item.first_name,item.last_name].filter(Boolean).join(' ')||'System'} · {date(item.created_at)}{item.reason?` · ${item.reason}`:''}</span></article>):<p>No status history found.</p>}</section>
      {selected.assigned_staff_name&&<section className="hc-request-assignment-summary" aria-label="Staff assignment"><div className="hc-assignment-heading"><span>Assigned staff</span><b>{selected.assigned_staff_name}</b></div><div className="hc-assignment-details"><div><span>Scheduled visit</span><b>{selected.scheduled_visit_at?date(selected.scheduled_visit_at):'Not scheduled'}</b></div>{selected.assignment_notes&&<div className="hc-assignment-notes"><span>Assignment notes</span><b>{selected.assignment_notes}</b></div>}</div></section>}
      {canUpdate&&['ACCEPTED','ASSIGNED'].includes(selected.status)&&<section className="hc-request-status-form"><h3>{selected.assignment_id?'Reassign request':'Assign request to staff'}</h3><label><span>Eligible security guard *</span><select value={assignedStaffId} onChange={(e)=>setAssignedStaffId(e.target.value)}><option value="">Choose active security guard</option>{assignableStaff.map((person)=><option key={person.id} value={person.id} disabled={!person.can_receive_tasks}>{[person.first_name,person.last_name].filter(Boolean).join(' ')} · Security Guard{person.designation?` · ${person.designation}`:''}{!person.can_receive_tasks?' · App login not linked':''}</option>)}</select></label><label><span>Scheduled visit (optional)</span><input type="datetime-local" value={scheduledVisitAt} onChange={(e)=>setScheduledVisitAt(e.target.value)}/></label><label><span>Assignment notes (optional)</span><textarea rows={3} maxLength={2000} value={assignmentNotes} onChange={(e)=>setAssignmentNotes(e.target.value)} placeholder="Instructions for the assigned staff member"/></label><button type="button" className="society-add-button" disabled={saving||!assignedStaffId||!assignableStaff.find((person)=>person.id===assignedStaffId)?.can_receive_tasks} onClick={assignRequest}>{saving?'Saving…':selected.assignment_id?'Save reassignment':'Assign staff'}</button></section>}
      {canUpdate&&selected.status==='PENDING'&&<section className={`hc-request-status-form${statusMode?' change-mode':''}`}><h3>Change request status</h3><label><span>New status</span><select value={nextStatus} onChange={(e)=>{setNextStatus(e.target.value);setDetailError('');}}><option value="">Choose a status</option><option value="ACCEPTED">Accepted</option><option value="REJECTED">Rejected</option></select></label>{nextStatus==='REJECTED'&&<label><span>Rejection reason *</span><textarea maxLength={2000} rows={3} value={rejectionReason} onChange={(e)=>setRejectionReason(e.target.value)} placeholder="Explain why this request is being rejected"/></label>}<button type="button" className="society-add-button" disabled={saving||!nextStatus} onClick={updateStatus}>{saving?'Saving…':'Save status'}</button></section>}
    </>}</div><footer><button type="button" className="society-workflow-action" onClick={()=>setSelected(null)}>Close</button></footer></section></div>}
  </>;
}
