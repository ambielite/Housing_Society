import { useState } from 'react';
import Alert from '../../../components/ui/Alert';
import { DOCUMENT_TYPES, SENSITIVITIES, VISIBILITIES, visibilityHelp } from './documentVaultOptions';

export default function UploadDocumentForm({ folders, societyId, onSubmit, onCancel, saving, error }) {
  const [files, setFiles] = useState([]);
  const [folderId, setFolderId] = useState('');
  const [documentType, setDocumentType] = useState('OTHER');
  const [title, setTitle] = useState('');
  const [sensitivity, setSensitivity] = useState('INTERNAL');
  const [visibility, setVisibility] = useState('COMMITTEE_ONLY');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const allowed = '.pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx';

  return (
    <form className="stack-form document-vault-form document-upload-form" onSubmit={(event) => {
      event.preventDefault();
      if (!files.length || !folderId) return;
      onSubmit({ files, onFileUploaded: (uploadedFile) => setFiles((current) => current.filter((file) => file !== uploadedFile)), societyId, folderId, documentType, title: title.trim(), sensitivity, visibility, effectiveDate, expiryDate });
    }}>
      {error && <Alert variant="error">{error}</Alert>}
      <p className="document-upload-intro">Add one or more files to the society vault and set who can access them.</p>

      <section className="document-upload-section">
        <header className="document-upload-section-title"><h3>Document information</h3></header>
        <div className="document-upload-grid">
          <label className="field document-upload-wide">Document title<input className="input" required maxLength={255} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Society Bylaws 2026 Edition" /></label>
          <label className="field">Folder<select className="input" required value={folderId} onChange={(event) => setFolderId(event.target.value)}><option value="">Select folder</option>{folders.filter((folder) => folder.status === 'ACTIVE').map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label>
          <label className="field">Document type<select className="input" value={documentType} onChange={(event) => setDocumentType(event.target.value)}>{DOCUMENT_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
        </div>
      </section>

      <section className="document-upload-section">
        <header className="document-upload-section-title"><h3>Upload files</h3><span>PDF, PNG, JPEG, Word or Excel; maximum 20 MB per file</span></header>
        <label className="field document-upload-file">Choose files<input className="input" type="file" multiple accept={allowed} onChange={(event) => {
          const selected = Array.from(event.target.files || []);
          setFiles((current) => {
            const existing = new Set(current.map((file) => `${file.name}:${file.size}:${file.lastModified}`));
            return [...current, ...selected.filter((file) => !existing.has(`${file.name}:${file.size}:${file.lastModified}`))];
          });
          event.target.value = '';
        }} /></label>
        {files.length > 0 && <ul className="document-upload-file-list" aria-label="Selected files">
          {files.map((file) => <li key={`${file.name}:${file.size}:${file.lastModified}`}>
            <span>{file.name} <small>({(file.size / 1024 / 1024).toFixed(2)} MB)</small></span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFiles((current) => current.filter((item) => item !== file))} disabled={saving} aria-label={`Remove ${file.name}`}>Remove</button>
          </li>)}
        </ul>}
      </section>

      <section className="document-upload-section">
        <header className="document-upload-section-title"><h3>Access and dates</h3><span>Control document access and validity</span></header>
        <div className="document-upload-grid">
          <label className="field">Sensitivity<select className="input" value={sensitivity} onChange={(event) => setSensitivity(event.target.value)}>{SENSITIVITIES.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="field">Visibility<select className="input" value={visibility} onChange={(event) => setVisibility(event.target.value)}>{VISIBILITIES.map((value) => <option key={value}>{value}</option>)}</select><span className="field-hint">{visibilityHelp(visibility)}</span></label>
          <label className="field">Effective date<input className="input" type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} /></label>
          <label className="field">Expiry date<input className="input" type="date" min={effectiveDate || undefined} value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} /></label>
        </div>
      </section>

      <div className="form-actions document-upload-actions"><button className="btn btn-primary" disabled={saving || !files.length || !folderId || !title.trim()}>{saving ? 'Uploading…' : files.length ? `Upload ${files.length} document${files.length === 1 ? '' : 's'}` : 'Select files'}</button><button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>Cancel</button></div>
    </form>
  );
}
