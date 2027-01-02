import { useDashboardFeedback } from '../../../lib/useDashboardFeedback.js';
import { dispatchActionToast } from '../../../lib/actionToastEvents.js';
import { confirmDashboardAction } from '../../../lib/dashboardConfirmation.js';
import {
    useCallback,
    useEffect,
    useMemo,
    useState
} from "react";
import { useSearchParams } from "react-router-dom";
import useSociety from "../../../app/store/useSociety";
import SocietyIdPrompt from "../../../components/ui/SocietyIdPrompt";

import {
    SquarePen,
    Plus,
    RefreshCw,
    Search,
    Trash2,
    UserCheck,
    Users,
    UserRound,
    FileText,
    Eye,
    Download,
    X
} from "lucide-react";

import residentApi from "../api/resident.api";
import residentKycApi from "../api/residentKyc.api";
import ownerUnitApi from "../api/ownerUnit.api";
import occupancyApi from "../api/occupancy.api";
import unitApi from "../../units/api/unit.api";
import floorApi from "../../floors/api/floor.api";
import towerApi from "../../towers/api/tower.api";
import ResidentForm from "../components/ResidentForm";
import { RecordDetailsModal } from "../../../components/ui/Modal";


const rowsFrom = (response) => {

    const rows =
        Array.isArray(response)
            ? response
            : response?.data ||
              response?.residents ||
              [];

    return Array.isArray(rows)
        ? rows
        : [];
};

const profileImageUrl = (url) => {
    if (!url) return undefined;
    const value = String(url).trim().replaceAll("\\", "/");
    if (/^https?:\/\//i.test(value)) return value;
    const base = import.meta.env.VITE_LEGACY_API_BASE_URL || "http://localhost:5000/api";
    return `${new URL(base, window.location.origin).origin}/${value.replace(/^\/+/, "")}`;
};


const ResidentListPage = () => {
    const { societyId } = useSociety();

    const [searchParams, setSearchParams] = useSearchParams();

    const [residents, setResidents] =
        useState([]);

    const [residentUnits, setResidentUnits] =
        useState({});

    const [loading, setLoading] =
        useState(true);

    const [error, setError] = useDashboardFeedback('', 'error');

    const [search, setSearch] =
        useState("");

    const [showForm, setShowForm] =
        useState(false);

    const [editingResident, setEditingResident] =
        useState(null);
    const [viewingResident, setViewingResident] = useState(null);
    const [residentDocuments, setResidentDocuments] = useState([]);
    const [residentDocumentsLoading, setResidentDocumentsLoading] = useState(false);
    const [residentDocumentsError, setResidentDocumentsError] = useState("");
    const [documentPreview, setDocumentPreview] = useState(null);
    const [documentPreviewUrl, setDocumentPreviewUrl] = useState("");
    const [documentBusyId, setDocumentBusyId] = useState("");

    useEffect(() => {
        if (!viewingResident?.id) {
            setResidentDocuments([]);
            setResidentDocumentsError("");
            setDocumentPreview(null);
            setDocumentPreviewUrl("");
            return undefined;
        }

        let active = true;
        setResidentDocumentsLoading(true);
        setResidentDocumentsError("");
        setDocumentPreview(null);
        setDocumentPreviewUrl("");
        residentKycApi.getByResident(viewingResident.id)
            .then((response) => {
                if (!active) return;
                const documents = Array.isArray(response?.data)
                    ? response.data
                    : Array.isArray(response)
                        ? response
                        : [];
                setResidentDocuments(documents);
            })
            .catch((requestError) => {
                if (!active) return;
                setResidentDocumentsError(requestError.response?.data?.message || "Could not load this resident's documents.");
            })
            .finally(() => {
                if (active) setResidentDocumentsLoading(false);
            });

        return () => {
            active = false;
        };
    }, [viewingResident?.id]);

    useEffect(() => () => {
        if (documentPreviewUrl) URL.revokeObjectURL(documentPreviewUrl);
    }, [documentPreviewUrl]);

    const openResidentDocument = async (document) => {
        setDocumentBusyId(document.id);
        setResidentDocumentsError("");
        try {
            const file = await residentKycApi.getFile(document.id);
            const url = URL.createObjectURL(file);
            setDocumentPreview(document);
            setDocumentPreviewUrl(url);
        } catch (requestError) {
            setResidentDocumentsError(requestError.response?.data?.message || "Could not open this document.");
        } finally {
            setDocumentBusyId("");
        }
    };

    useEffect(() => {
        if (searchParams.get("new") !== "1") return;
        setEditingResident(null);
        setShowForm(true);
        setSearchParams({}, { replace: true });
    }, [searchParams, setSearchParams]);


    const closeForm = () => {

        setShowForm(false);
        setEditingResident(null);

    };


    const loadResidents = useCallback(async () => {

        if (!societyId) {
            setResidents([]);
            setResidentUnits({});
            setLoading(false);
            setError("");
            return;
        }

        try {

            setLoading(true);
            setError("");

            const response =
                await residentApi.getAll();
            const residentRows = rowsFrom(response);
            setResidents(residentRows);

            // Load the resident-to-unit relationships and resolve their tower
            // names for display. Keep this secondary so a metadata error does
            // not prevent the resident directory from loading.
            const [ownersResult, unitsResult, floorsResult, towersResult] = await Promise.allSettled([
                ownerUnitApi.getAll(),
                unitApi.getAll(),
                floorApi.getAll(),
                towerApi.getAll()
            ]);
            if ([ownersResult, unitsResult, floorsResult, towersResult].every((result) => result.status === "fulfilled")) {
                const owners = rowsFrom(ownersResult.value).filter((item) => item.status === "ACTIVE");
                const unitsById = new Map(rowsFrom(unitsResult.value).map((item) => [item.id, item]));
                const floorsById = new Map(rowsFrom(floorsResult.value).map((item) => [item.id, item]));
                const towersById = new Map(rowsFrom(towersResult.value).map((item) => [item.id, item]));
                const assignments = {};
                const assignedUnitIds = {};
                const addAssignment = (residentId, unit) => {
                    const residentKey = String(residentId);
                    const unitKey = String(unit.id);
                    (assignedUnitIds[residentKey] ||= new Set());
                    if (assignedUnitIds[residentKey].has(unitKey)) return;
                    assignedUnitIds[residentKey].add(unitKey);

                    const floor = floorsById.get(unit.floorId);
                    const tower = floor && towersById.get(floor.towerId);
                    (assignments[residentKey] ||= []).push({
                        unitName: unit.unitName || unit.name,
                        unitNumber: unit.unitNumber,
                        towerName: tower?.name
                    });
                };

                owners.forEach((owner) => {
                    const unit = unitsById.get(owner.unitId);
                    if (!unit) return;
                    addAssignment(owner.ownerId, unit);
                });

                const tenantResidents = residentRows.filter((resident) => resident.role === "TENANT");
                const tenantOccupancies = await Promise.allSettled(tenantResidents.map((resident) =>
                    occupancyApi.getByResident(resident.id)
                ));
                tenantOccupancies.forEach((result, index) => {
                    if (result.status !== "fulfilled") return;
                    const resident = tenantResidents[index];
                    rowsFrom(result.value)
                        .filter((occupancy) => occupancy.isCurrent)
                        .forEach((occupancy) => {
                            const unit = unitsById.get(occupancy.unitId);
                            if (!unit) return;
                            addAssignment(resident.id, unit);
                        });
                });
                setResidentUnits(assignments);
            } else {
                setResidentUnits({});
            }

        } catch (err) {

            console.error(
                "Load residents error:",
                err
            );

            setError(
                err.response?.data?.message ||
                "Could not load residents. Please try again."
            );

        } finally {

            setLoading(false);

        }

    }, [societyId, setError]);


    useEffect(() => {

        loadResidents();

    }, [loadResidents]);


    useEffect(() => {

        if (!showForm) {
            return undefined;
        }

        const previousOverflow =
            document.body.style.overflow;

        document.body.style.overflow =
            "hidden";


        const handleKeyDown = (event) => {

            if (event.key === "Escape") {
                closeForm();
            }

        };


        window.addEventListener(
            "keydown",
            handleKeyDown
        );


        return () => {

            document.body.style.overflow =
                previousOverflow;

            window.removeEventListener(
                "keydown",
                handleKeyDown
            );

        };

    }, [showForm]);


    const filteredResidents = useMemo(() => {

        const query =
            search
                .trim()
                .toLowerCase();


        if (!query) {
            return residents;
        }


        return residents.filter(
            (resident) => {

                return [
                    resident.firstName,
                    resident.middleName,
                    resident.lastName,
                    resident.displayName,
                    resident.email,
                    resident.mobile,
                    resident.alternateMobile,
                    resident.role,
                    resident.status,
                    ...(residentUnits[resident.id] || []).flatMap((assignment) => [
                        assignment.towerName,
                        assignment.unitName,
                        assignment.unitNumber
                    ])
                ].some(
                    (value) =>
                        String(value || "")
                            .toLowerCase()
                            .includes(query)
                );

            }
        );

    }, [residents, residentUnits, search]);


    const openCreate = () => {

        setEditingResident(null);
        setShowForm(true);

    };


    const openEdit = (resident) => {

        setEditingResident(resident);
        setShowForm(true);

    };


    const handleDelete = async (resident) => {

        if (
            !await confirmDashboardAction(
                `Are you sure you want to delete ${resident.displayName || resident.firstName}?`
            )
        ) {
            return;
        }


        try {

            await residentApi.delete(
                resident.id,
                resident.societyId
            );

            await loadResidents();

        } catch (err) {

            dispatchActionToast("error",
                err.response?.data?.message ||
                "Failed to delete resident."
            );

        }

    };


    const handleFormSuccess = async () => {

        closeForm();

        await loadResidents();

    };


    const activeCount =
        residents.filter(
            (resident) =>
                resident.status === "ACTIVE"
        ).length;


    const pendingCount =
        residents.filter(
            (resident) =>
                resident.status === "PENDING"
        ).length;

    const linkedFamilyMembers = viewingResident
        ? residents.filter((item) => item.role === "FAMILY_MEMBER" && String(item.familyOwnerId) === String(viewingResident.id))
        : [];
    const linkedFamilyOwner = viewingResident?.role === "FAMILY_MEMBER"
        ? residents.find((item) => String(item.id) === String(viewingResident.familyOwnerId))
        : null;

    if (!societyId) {
        return (
            <section className="society-dashboard module-shell-page resident-module-page">
                <header className="society-heading">
                    <div>
                        <div className="society-eyebrow"><span className="society-eyebrow-dot" /> RESIDENT MANAGEMENT</div>
                        <h1>Residents</h1>
                        <p>Manage resident profiles, roles, contact details, and stakeholder status.</p>
                    </div>
                </header>
                <SocietyIdPrompt />
            </section>
        );
    }


    return (

        <section className="society-dashboard module-shell-page resident-module-page">

            {/* Heading */}

            <header className="society-heading">

                <div>

                    <div className="society-eyebrow">

                        <span className="society-eyebrow-dot" />

                        RESIDENT MANAGEMENT

                    </div>

                    <h1>
                        Residents
                    </h1>

                    <p>
                        Manage resident profiles, roles,
                        contact details, and stakeholder status.
                    </p>

                </div>


                <button
                    className="society-add-button"
                    onClick={openCreate}
                >

                    <Plus
                        size={18}
                        strokeWidth={2.4}
                    />

                    Add Resident

                </button>

            </header>


            {/* Error */}

            {error && (

                <div
                    className="society-error"
                    role="alert"
                >

                    {error}

                    <button
                        onClick={loadResidents}
                    >
                        Try again
                    </button>

                </div>

            )}


            {/* Stats */}

            <div className="society-stats">

                <article className="society-stat-card">

                    <span className="society-stat-icon society-stat-icon-blue">

                        <Users size={19} />

                    </span>

                    <div>

                        <span className="society-stat-label">
                            Total residents
                        </span>

                        <strong>
                            {loading
                                ? "—"
                                : residents.length}
                        </strong>

                    </div>

                    <span className="society-stat-note">
                        In resident registry
                    </span>

                </article>


                <article className="society-stat-card">

                    <span className="society-stat-icon society-stat-icon-green">

                        <UserCheck size={19} />

                    </span>

                    <div>

                        <span className="society-stat-label">
                            Active residents
                        </span>

                        <strong>
                            {loading
                                ? "—"
                                : activeCount}
                        </strong>

                    </div>

                    <span className="society-stat-note">
                        Currently active
                    </span>

                </article>


                <article className="society-stat-card">

                    <span className="society-stat-icon society-stat-icon-violet">

                        <UserRound size={19} />

                    </span>

                    <div>

                        <span className="society-stat-label">
                            Pending
                        </span>

                        <strong>
                            {loading
                                ? "—"
                                : pendingCount}
                        </strong>

                    </div>

                    <span className="society-stat-note">
                        Awaiting activation
                    </span>

                </article>

            </div>


            {/* Resident List */}

            <section className="society-list-panel">

                <div className="society-list-heading">

                    <div>

                        <h2>
                            Resident directory
                        </h2>

                        <p>
                            View and manage registered residents.
                        </p>

                    </div>


                    <span className="society-count">

                        {loading
                            ? "Loading"
                            : `${filteredResidents.length} ${
                                filteredResidents.length === 1
                                    ? "resident"
                                    : "residents"
                            }`}

                    </span>

                </div>


                {/* Toolbar */}

                <div className="society-toolbar">

                    <label className="society-search">

                        <Search size={17} />

                        <input
                            aria-label="Search residents"
                            placeholder="Search name, mobile, email, tower, unit, or role..."
                            value={search}
                            onChange={(event) =>
                                setSearch(
                                    event.target.value
                                )
                            }
                        />


                    </label>


                    <button
                        className="society-refresh-button"
                        onClick={loadResidents}
                        disabled={loading}
                    >

                        <RefreshCw
                            size={16}
                            className={
                                loading
                                    ? "society-spinning"
                                    : ""
                            }
                        />

                        Refresh

                    </button>

                </div>


                {/* Loading */}

                {loading ? (

                    <div className="society-loading">

                        <span className="society-loader" />

                        Loading residents...

                    </div>

                ) : filteredResidents.length === 0 ? (

                    /* Empty */

                    <div className="society-empty">

                        <span className="society-empty-icon">

                            <Users size={24} />

                        </span>

                        <h3>

                            {search
                                ? "No matching residents"
                                : "No residents yet"}

                        </h3>

                        <p>

                            {search
                                ? "Try another name, mobile number, email, tower, unit, or role."
                                : "Add your first resident to start managing the resident directory."}

                        </p>


                        {!search && (

                            <button
                                className="society-add-button"
                                onClick={openCreate}
                            >

                                <Plus size={17} />

                                Add your first resident

                            </button>

                        )}

                    </div>

                ) : (

                    /* Table */

                    <div className="society-table-wrap">

                        <table className="society-table">

                            <thead>

                                <tr>

                                    <th>
                                        Resident
                                    </th>

                                    <th>
                                        Contact
                                    </th>

                                    <th>
                                        Role
                                    </th>

                                    <th>
                                        Status
                                    </th>

                                    <th className="society-actions-heading">
                                        Actions
                                    </th>

                                </tr>

                            </thead>


                            <tbody>

                                {filteredResidents.map(
                                    (resident) => {

                                        const displayName =
                                            resident.displayName ||
                                            [
                                                resident.firstName,
                                                resident.middleName,
                                                resident.lastName
                                            ]
                                                .filter(Boolean)
                                                .join(" ") ||
                                            "Unnamed resident";


                                        return (

                                            <tr
                                                key={resident.id}
                                            >

                                                {/* Resident */}

                                                <td>

                                                    <div className="society-name-cell resident-profile-cell">

                                                        <span className="society-avatar">

                                                            {resident.profilePhoto ? <img src={profileImageUrl(resident.profilePhoto)} alt="" className="resident-table-photo" onError={(event) => { event.currentTarget.hidden = true; }} /> : <UserRound size={19} />}

                                                        </span>


                                                        <span className="resident-profile-copy">

                                                            <button type="button" className="record-details-trigger" onClick={() => setViewingResident(resident)}>
                                                                {displayName}
                                                            </button>

                                                            <small>
                                                                {resident.email ||
                                                                    "Email not added"}
                                                            </small>
                                                            {(residentUnits[resident.id] || []).map((assignment, index) => (
                                                                <small key={`${resident.id}-${assignment.unitNumber}-${index}`}>
                                                                    {assignment.towerName ? `${assignment.towerName} · ` : ""}Unit {assignment.unitNumber || "—"}
                                                                </small>
                                                            ))}

                                                        </span>

                                                    </div>

                                                </td>


                                                {/* Contact */}

                                                <td>

                                                    {resident.mobile ? (
                                                        <span>
                                                            {resident.mobile}
                                                        </span>

                                                    ) : (

                                                        <span className="society-muted">
                                                            Not provided
                                                        </span>

                                                    )}

                                                    <br />

                                                    

                                                </td>


                                                {/* Role */}

                                                <td>

                                                    <span>

                                                        {(resident.role ||
                                                            "PRIMARY_OWNER")
                                                            .replaceAll(
                                                                "_",
                                                                " "
                                                            )}

                                                    </span>

                                                </td>


                                                {/* Status */}

                                                <td>

                                                    <span className={`badge badge-${String(resident.status || "PENDING").toLowerCase().replaceAll("_", "-")}`}>
                                                        {(resident.status || "PENDING")
                                                            .toLowerCase()
                                                            .replaceAll("_", " ")
                                                            .replace(/\b\w/g, (letter) => letter.toUpperCase())}
                                                    </span>

                                                </td>


                                                {/* Actions */}

                                                <td>

                                                    <div className="society-row-actions">

                                                        <button
                                                            className="society-icon-action"
                                                            title="Edit resident"
                                                            aria-label={`Edit ${displayName}`}
                                                            onClick={() =>
                                                                openEdit(
                                                                    resident
                                                                )
                                                            }
                                                        >

                                                            <SquarePen size={16} />

                                                        </button>


                                                        <button
                                                            className="society-icon-action society-delete-action"
                                                            title="Delete resident"
                                                            aria-label={`Delete ${displayName}`}
                                                            onClick={() =>
                                                                handleDelete(
                                                                    resident
                                                                )
                                                            }
                                                        >

                                                            <Trash2 size={16} />

                                                        </button>

                                                    </div>

                                                </td>

                                            </tr>

                                        );

                                    }
                                )}

                            </tbody>

                        </table>

                    </div>

                )}

            </section>


            {/* Form Modal */}

            {showForm && (

                <div
                    className="society-modal-layer"
                    onMouseDown={(event) => {

                        if (
                            event.target ===
                            event.currentTarget
                        ) {
                            closeForm();
                        }

                    }}
                >

                    <ResidentForm
                        key={
                            editingResident?.id ||
                            "new-resident"
                        }
                        resident={
                            editingResident
                        }
                        residents={residents}
                        onClose={
                            closeForm
                        }
                        onSuccess={
                            handleFormSuccess
                        }
                    />

                </div>

            )}

            {viewingResident && <RecordDetailsModal title={viewingResident.displayName || [viewingResident.firstName, viewingResident.middleName, viewingResident.lastName].filter(Boolean).join(" ") || "Resident details"} subtitle="Resident profile and contact information" icon={UserRound} image={profileImageUrl(viewingResident.profilePhoto)} onClose={() => setViewingResident(null)} sections={[
                { title: "Personal information", fields: [["First name", viewingResident.firstName], ["Middle name", viewingResident.middleName], ["Last name", viewingResident.lastName], ["Date of birth", viewingResident.dateOfBirth], ["Gender", viewingResident.gender], ["Role", viewingResident.role], ["Status", viewingResident.status]] },
                ...(linkedFamilyOwner ? [{ title: "Family relationship", fields: [["Owner", linkedFamilyOwner.displayName || [linkedFamilyOwner.firstName, linkedFamilyOwner.middleName, linkedFamilyOwner.lastName].filter(Boolean).join(" ")], ["Owner role", linkedFamilyOwner.role === "CO_OWNER" ? "Co-owner" : "Primary owner"]] }] : []),
                ...(linkedFamilyMembers.length ? [{ title: "Family members", fields: linkedFamilyMembers.flatMap((member, index) => {
                    const memberName = member.displayName || [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");
                    return [[`Family member ${index + 1}`, memberName], [`Contact ${index + 1}`, member.mobile || member.email || "No contact details"]];
                }) }] : []),
                { title: "Contact", fields: [["Email", viewingResident.email], ["Mobile", viewingResident.mobile], ["Alternate mobile", viewingResident.alternateMobile], ["Address", viewingResident.address]] },
                { title: "Home and emergency contact", fields: [["Units", (residentUnits[viewingResident.id] || []).map((assignment) => `${assignment.towerName ? `${assignment.towerName} · ` : ""}Unit ${assignment.unitNumber || "—"}`).join(", ") || null], ["Emergency contact", viewingResident.emergencyContactName], ["Emergency phone", viewingResident.emergencyContactMobile]] }
            ]}>
                <section className="record-details-section resident-kyc-details">
                    <h3>Identity documents</h3>
                    {residentDocumentsLoading ? (
                        <p className="muted">Loading resident documents…</p>
                    ) : residentDocumentsError ? (
                        <p className="resident-kyc-error" role="alert">{residentDocumentsError}</p>
                    ) : residentDocuments.length === 0 ? (
                        <p className="muted">No identity documents have been uploaded for this resident.</p>
                    ) : (
                        <div className="resident-kyc-document-list">
                            {residentDocuments.map((document) => (
                                <article className="resident-kyc-document" key={document.id}>
                                    <span className="resident-kyc-document-icon"><FileText size={18} /></span>
                                    <div className="resident-kyc-document-info">
                                        <strong>{document.documentName || document.documentType || "Resident document"}</strong>
                                        <span>{document.fileName || "Uploaded file"} · {String(document.verificationStatus || "PENDING").replaceAll("_", " ")}</span>
                                    </div>
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm resident-kyc-view-button"
                                        onClick={() => openResidentDocument(document)}
                                        disabled={documentBusyId === document.id}
                                    >
                                        <Eye size={15} />
                                        {documentBusyId === document.id ? "Opening…" : "View"}
                                    </button>
                                </article>
                            ))}
                        </div>
                    )}
                    {documentPreview && documentPreviewUrl && (
                        <div className="resident-kyc-preview-overlay" role="dialog" aria-modal="true" aria-label={documentPreview.documentName || "Identity document preview"}>
                            <div className="resident-kyc-preview-panel">
                                <header className="resident-kyc-preview-heading">
                                    <div>
                                        <span>IDENTITY DOCUMENT</span>
                                        <strong>{documentPreview.documentName || documentPreview.fileName || "Document preview"}</strong>
                                    </div>
                                    <div className="resident-kyc-preview-actions">
                                        <a
                                            className="btn btn-secondary btn-sm"
                                            href={documentPreviewUrl}
                                            download={documentPreview.fileName || "resident-document"}
                                        >
                                            <Download size={15} /> Download
                                        </a>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setDocumentPreview(null); setDocumentPreviewUrl(""); }} aria-label="Close document preview">
                                            <X size={16} />
                                        </button>
                                    </div>
                                </header>
                                <div className="resident-kyc-preview-content">
                                    {documentPreview.mimeType === "application/pdf" || /\.pdf$/i.test(documentPreview.fileName || "") ? (
                                        <iframe title={documentPreview.documentName || "Resident document preview"} src={documentPreviewUrl} />
                                    ) : (
                                        <img src={documentPreviewUrl} alt={documentPreview.documentName || "Resident identity document"} />
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </section>
            </RecordDetailsModal>}

        </section>

    );

};

export default ResidentListPage;
