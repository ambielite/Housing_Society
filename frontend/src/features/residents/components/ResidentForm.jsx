import { useDashboardFeedback } from '../../../lib/useDashboardFeedback.js';
import { useEffect, useState } from "react";
import { Camera, Eye, EyeOff, X } from "lucide-react";

import societyApi from "../../societies/api/society.api";
import towerApi from "../../towers/api/tower.api";
import floorApi from "../../floors/api/floor.api";
import unitApi from "../../units/api/unit.api";
import residentApi from "../api/resident.api";
import residentKycApi from "../api/residentKyc.api";
import { PHONE_PATTERN, phoneInputProps, sanitizePhone } from "../../../utils/phone";
import unitLocationLabel from "../../../utils/unitLocation";

const RESIDENT_ROLES = [
    ["PRIMARY_OWNER", "Primary owner"],
    ["CO_OWNER", "Co-owner"],
    ["TENANT", "Tenant"],
    ["FAMILY_MEMBER", "Family member"],
    ["PROPERTY_MANAGER", "Property manager"]
];

const RESIDENT_STATUSES = [
    ["PENDING", "Pending"],
    ["ACTIVE", "Active"],
    ["SUSPENDED", "Suspended"],
    ["BLACKLISTED", "Blacklisted"],
    ["ARCHIVED", "Archived"]
];

const rowsFrom = (response) => {
    const rows = Array.isArray(response) ? response : response?.data || response?.societies;
    return Array.isArray(rows) ? rows : [];
};

const unitRowsFrom = (response) => {
    const rows = Array.isArray(response) ? response : response?.data || response?.units;
    return Array.isArray(rows) ? rows : [];
};

const initialValues = (resident) => ({
    societyId: resident?.societyId || "",
    userId: resident?.userId || "",
    towerId: "",
    unitId: "",
    firstName: resident?.firstName || "",
    middleName: resident?.middleName || "",
    lastName: resident?.lastName || "",
    dateOfBirth: resident?.dateOfBirth || "",
    email: resident?.email || "",
    mobile: resident?.mobile || "",
    alternateMobile: resident?.alternateMobile || "",
    emergencyContactName: resident?.emergencyContactName || "",
    emergencyContactMobile: resident?.emergencyContactMobile || "",
    emergencyContactRelation: resident?.emergencyContactRelation || "",
    role: resident?.role || "",
    familyOwnerId: resident?.familyOwnerId || "",
    status: resident?.status || "PENDING",
    directoryPhoneVisible: Boolean(resident?.directoryPhoneVisible),
    remarks: resident?.remarks || ""
});

const normalizeName = (value) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
const profileImageUrl = (url) => !url || /^https?:\/\//i.test(url) ? url : `${new URL(import.meta.env.VITE_LEGACY_API_BASE_URL || "http://localhost:5000/api", window.location.origin).origin}${url}`;

const ResidentForm = ({ resident, residents = [], onClose, onSuccess }) => {
    const [values, setValues] = useState(() => initialValues(resident));
    const [touchedPhones, setTouchedPhones] = useState({});
    const [societies, setSocieties] = useState([]);
    const [residentRoleUsers, setResidentRoleUsers] = useState([]);
    const [accountMode, setAccountMode] = useState("existing");
    const [accountPassword, setAccountPassword] = useState("");
    const [showAccountPassword, setShowAccountPassword] = useState(false);
    const [towers, setTowers] = useState([]);
    const [towerFloors, setTowerFloors] = useState([]);
    const [allFloors, setAllFloors] = useState([]);
    const [units, setUnits] = useState([]);
    const [loadingSocieties, setLoadingSocieties] = useState(true);
    const [loadingUnits, setLoadingUnits] = useState(false);
    const [loadingTowers, setLoadingTowers] = useState(false);
    const [loadingTowerFloors, setLoadingTowerFloors] = useState(false);
    const [loadingResidentRoleUsers, setLoadingResidentRoleUsers] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useDashboardFeedback('', 'error');
    const [createdResidentId, setCreatedResidentId] = useState("");
    const [profilePicture, setProfilePicture] = useState(null);
    const [picturePreview, setPicturePreview] = useState(profileImageUrl(resident?.profilePhoto));
    const [kycFiles, setKycFiles] = useState({});
    const [uploadedKycFiles, setUploadedKycFiles] = useState({});

    const requiredKycTypes = values.role === "TENANT"
        ? ["AADHAAR", "PAN", "POLICE_VERIFICATION"]
        : ["PRIMARY_OWNER", "CO_OWNER", "FAMILY_MEMBER"].includes(values.role)
            ? ["AADHAAR", "PAN"]
            : [];
    const eligibleFamilyOwners = residents.filter((item) =>
        item.id !== resident?.id &&
        item.societyId === values.societyId &&
        ["PRIMARY_OWNER", "CO_OWNER"].includes(item.role) &&
        item.status === "ACTIVE"
    );

    useEffect(() => {
        if (!profilePicture) return;
        const preview = URL.createObjectURL(profilePicture);
        setPicturePreview(preview);
        return () => URL.revokeObjectURL(preview);
    }, [profilePicture]);

    useEffect(() => {
        if (!profilePicture) setPicturePreview(profileImageUrl(resident?.profilePhoto));
    }, [profilePicture, resident?.profilePhoto]);

    useEffect(() => {
        let isMounted = true;

        societyApi.getAll()
            .then((response) => {
                if (isMounted) setSocieties(rowsFrom(response));
            })
            .catch((err) => {
                if (isMounted) {
                    setError(err.response?.data?.message || "Could not load societies. Please try again.");
                }
            })
            .finally(() => {
                if (isMounted) setLoadingSocieties(false);
            });

        return () => { isMounted = false; };
    }, []);

    useEffect(() => {
        let isMounted = true;
        setUnits([]);
        setTowers([]);
        setTowerFloors([]);
        setAllFloors([]);
        if (!values.societyId) {
            setLoadingUnits(false);
            setLoadingTowers(false);
            return () => { isMounted = false; };
        }

        setLoadingUnits(true);
        setLoadingTowers(true);
        const societyConfig = { headers: { "x-society-id": values.societyId } };
        Promise.all([
            unitApi.getAll(societyConfig),
            towerApi.getBySociety(values.societyId, societyConfig),
            floorApi.getAll(societyConfig)
        ])
            .then(([unitResponse, towerResponse, floorResponse]) => {
                if (!isMounted) return;
                setUnits(unitRowsFrom(unitResponse));
                setTowers(rowsFrom(towerResponse));
                setAllFloors(rowsFrom(floorResponse));
            })
            .catch((err) => {
                if (isMounted) setError(err.response?.data?.message || "Could not load towers and units for this society.");
            })
            .finally(() => {
                if (isMounted) {
                    setLoadingUnits(false);
                    setLoadingTowers(false);
                }
            });

        return () => { isMounted = false; };
    }, [values.societyId]);

    useEffect(() => {
        let isMounted = true;
        setTowerFloors([]);
        if (!values.towerId) {
            setLoadingTowerFloors(false);
            return () => { isMounted = false; };
        }

        setLoadingTowerFloors(true);
        floorApi.getByTower(values.towerId, {
            headers: { "x-society-id": values.societyId }
        })
            .then((response) => {
                if (isMounted) setTowerFloors(unitRowsFrom(response));
            })
            .catch((err) => {
                if (isMounted) setError(err.response?.data?.message || "Could not load floors for this tower.");
            })
            .finally(() => {
                if (isMounted) setLoadingTowerFloors(false);
            });

        return () => { isMounted = false; };
    }, [values.towerId, values.societyId]);

    const towerFloorIds = new Set(towerFloors.map((floor) => floor.id));
    const floorsById = new Map([...allFloors, ...towerFloors].map((floor) => [String(floor.id), floor]));
    const towersById = new Map(towers.map((tower) => [String(tower.id), tower]));
    const visibleUnits = (values.towerId
        ? units.filter((unit) => towerFloorIds.has(unit.floorId))
        : units).filter((unit) => unit.status === "VACANT");

    const update = (event) => {
        const { name, value, type, checked } = event.target;
        if (["mobile", "alternateMobile", "emergencyContactMobile"].includes(name)) setTouchedPhones((current) => ({ ...current, [name]: true }));
        const nextValue = ["mobile", "alternateMobile", "emergencyContactMobile"].includes(name) ? sanitizePhone(value) : value;
        setValues((current) => ({
            ...current,
            [name]: type === "checkbox" ? checked : nextValue,
            ...(name === "societyId" ? { towerId: "", unitId: "", userId: "", familyOwnerId: "" } : {}),
            ...(name === "towerId" ? { unitId: "" } : {}),
            ...(name === "role" && !["PRIMARY_OWNER", "CO_OWNER", "TENANT"].includes(value) ? { unitId: "" } : {}),
            ...(name === "role" && value !== "FAMILY_MEMBER" ? { familyOwnerId: "" } : {})
        }));
        if (name === "role") {
            setKycFiles({});
            setUploadedKycFiles({});
        }
    };

    useEffect(() => {
        let isMounted = true;
        setResidentRoleUsers([]);
        if (!values.societyId) {
            setLoadingResidentRoleUsers(false);
            return () => { isMounted = false; };
        }

        setLoadingResidentRoleUsers(true);
        residentApi.getResidentRoleUsers(values.societyId, resident?.id)
            .then((response) => {
                if (!isMounted) return;
                const users = rowsFrom(response);
                setResidentRoleUsers(users);
                if (!users.length) setAccountMode("new");
            })
            .catch((err) => {
                if (isMounted) setError(err.response?.data?.message || "Could not load users assigned only the Resident role.");
            })
            .finally(() => {
                if (isMounted) setLoadingResidentRoleUsers(false);
            });

        return () => { isMounted = false; };
    }, [resident?.id, values.societyId]);

    const selectResidentAccount = (event) => {
        const userId = event.target.value;
        const account = residentRoleUsers.find((user) => user.id === userId);
        setValues((current) => ({
            ...current,
            userId,
            ...(account ? {
                firstName: account.first_name || "",
                middleName: "",
                lastName: account.last_name || "",
                email: account.email || "",
                mobile: account.phone || ""
            } : {})
        }));
    };

    const changeAccountMode = (event) => {
        setAccountMode(event.target.value);
        setAccountPassword("");
        setValues((current) => ({ ...current, userId: "" }));
    };

    const submit = async (event) => {
        event.preventDefault();
        setError("");

        if (!PHONE_PATTERN.test(values.mobile.trim())) {
            setError("Mobile number must contain exactly 10 digits.");
            return;
        }
        if ([values.alternateMobile, values.emergencyContactMobile].some((phone) => phone.trim() && !PHONE_PATTERN.test(phone.trim()))) {
            setError("Optional phone numbers must contain exactly 10 digits.");
            return;
        }

        const submittedName = normalizeName([
            values.firstName,
            values.middleName,
            values.lastName
        ].filter(Boolean).join(" "));
        const duplicateName = residents.some((existing) => {
            if (existing.id === resident?.id || existing.societyId !== values.societyId) return false;
            const existingName = normalizeName(existing.displayName || [
                existing.firstName,
                existing.middleName,
                existing.lastName
            ].filter(Boolean).join(" "));
            return existingName === submittedName;
        });

        if (duplicateName) {
            setError("A resident with this name already exists in this society.");
            return;
        }

        if (values.role === "FAMILY_MEMBER" && !values.familyOwnerId) {
            setError("Select the owner this family member belongs to.");
            return;
        }

        if (!resident && ["PRIMARY_OWNER", "CO_OWNER", "TENANT"].includes(values.role) && !values.unitId) {
            setError("Select a vacant unit before creating this resident.");
            return;
        }

        if (!resident && requiredKycTypes.some((type) => !kycFiles[type])) {
            setError("Upload all required resident documents for the selected role.");
            return;
        }

        const payload = {
            ...values,
            familyOwnerId: values.familyOwnerId || null,
            firstName: values.firstName.trim(),
            middleName: values.middleName.trim() || null,
            lastName: values.lastName.trim(),
            mobile: values.mobile.trim(),
            email: values.email.trim() || null,
            alternateMobile: values.alternateMobile.trim() || null,
            emergencyContactName: values.emergencyContactName.trim() || null,
            emergencyContactMobile: values.emergencyContactMobile.trim() || null,
            emergencyContactRelation: values.emergencyContactRelation.trim() || null,
            remarks: values.remarks.trim() || null
        };
        if (resident) {
            if (values.userId === resident.userId) delete payload.userId;
            delete payload.accountPassword;
            delete payload.status;
        } else if (accountMode === "new") {
            delete payload.userId;
            payload.accountPassword = accountPassword;
        } else {
            delete payload.accountPassword;
        }
        payload.dateOfBirth = values.dateOfBirth || null;
        if (profilePicture) payload.profilePicture = profilePicture;

        let residentId = createdResidentId;
        const societyConfig = { headers: { "x-society-id": values.societyId } };
        try {
            setSaving(true);
            if (resident?.id) {
                await residentApi.update(resident.id, payload);
                if (values.status !== resident.status) {
                    await residentApi.updateStatus(resident.id, values.societyId, values.status, {
                        suppressSuccessToast: true
                    });
                }
            } else {
                if (!residentId) {
                    const result = await residentApi.create(payload, societyConfig);
                    const createdResident = result?.data || result?.resident || result;
                    residentId = createdResident.id;
                    setCreatedResidentId(residentId);
                }
                for (const documentType of requiredKycTypes) {
                    if (uploadedKycFiles[documentType]) continue;
                    await residentKycApi.upload({
                        societyId: values.societyId,
                        stakeholderId: residentId,
                        documentType,
                        documentName: documentType === "AADHAAR"
                            ? "Aadhaar card"
                            : documentType === "PAN"
                                ? "PAN card"
                                : "Police verification document",
                        file: kycFiles[documentType]
                    }, societyConfig);
                    setUploadedKycFiles((current) => ({ ...current, [documentType]: true }));
                }
                setCreatedResidentId("");
            }
            await onSuccess();
        } catch (err) {
            const message = err.response?.data?.message || "Could not save resident. Please try again.";
            setError(residentId
                ? `Resident and unit assignment were saved, but a document upload did not finish: ${message} You can retry saving to continue.`
                : message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="society-form-modal" role="dialog" aria-modal="true" aria-labelledby="resident-form-title">
            <header className="society-form-header">
                <div>
                    <h2 id="resident-form-title">{resident ? "Edit resident" : "Add resident"}</h2>
                    <p>{resident ? "Update this resident’s contact and directory details." : "Add a resident and their contact details to a society."}</p>
                </div>
                <button type="button" className="modal-close-btn" onClick={onClose} disabled={saving} aria-label="Close form">
                    <X size={20} />
                </button>
            </header>

            <form onSubmit={submit}>
                <div className="society-form-body">
                    {error && <div className="form-error" role="alert">{error}</div>}

                    <section className="form-section">
                        <header className="form-section-title"><h3>Resident information</h3><span>Fields marked with * are required</span></header>
                        <div className="form-grid">
                            <div className="form-group form-group-full">
                                <label htmlFor="resident-society">Society<span className="required">*</span></label>
                                {resident ? (
                                    <input id="resident-society" value={societies.find((item) => item.id === resident.societyId)?.name || "Selected society"} disabled />
                                ) : (
                                    <select id="resident-society" name="societyId" value={values.societyId} onChange={update} required disabled={loadingSocieties || societies.length === 0}>
                                        <option value="">{loadingSocieties ? "Loading societies…" : "Select a society"}</option>
                                        {societies.map((society) => <option key={society.id} value={society.id}>{society.name}</option>)}
                                    </select>
                                )}
                            </div>
                            {resident && <div className="form-group form-group-full">
                                <label htmlFor="resident-user-account">Resident app login account<span className="required">*</span></label>
                                <select id="resident-user-account" name="userId" value={values.userId} onChange={selectResidentAccount} required disabled={loadingResidentRoleUsers || residentRoleUsers.length === 0}>
                                    <option value="">{loadingResidentRoleUsers ? "Loading Resident accounts…" : residentRoleUsers.length ? "Select the account used by this resident" : "No eligible Resident accounts found"}</option>
                                    {residentRoleUsers.map((user) => <option key={user.id} value={user.id}>{[user.first_name, user.last_name].filter(Boolean).join(" ") || user.email} — {user.email}{user.phone ? ` · ${user.phone}` : ""}</option>)}
                                </select>
                                <small className="field-hint">Select the login this resident uses in the app. Check the name, email and mobile; this account link controls which assigned flat appears in Community.</small>
                            </div>}
                            {!resident && <div className="form-group form-group-full">
                                <label htmlFor="resident-account-mode">Login account setup<span className="required">*</span></label>
                                <select id="resident-account-mode" value={accountMode} onChange={changeAccountMode} disabled={!values.societyId || loadingResidentRoleUsers}>
                                    <option value="existing">Link an existing Resident account</option>
                                    <option value="new">Create a new account for this resident</option>
                                </select>
                                {accountMode === "existing" ? <>
                                    <label htmlFor="resident-user-account">Resident login account<span className="required">*</span></label>
                                    <select id="resident-user-account" name="userId" value={values.userId} onChange={selectResidentAccount} required disabled={!values.societyId || loadingResidentRoleUsers || residentRoleUsers.length === 0}>
                                        <option value="">{!values.societyId ? "Select a society first" : loadingResidentRoleUsers ? "Loading resident accounts…" : residentRoleUsers.length ? "Select a Resident role user" : "No eligible Resident users found"}</option>
                                        {residentRoleUsers.map((user) => <option key={user.id} value={user.id}>{[user.first_name, user.last_name].filter(Boolean).join(" ") || user.email} — {user.email}</option>)}
                                    </select>
                                    <small className="field-hint">Only active accounts with the Resident role in this society and no existing resident link are available.</small>
                                </> : <>
                                    <label htmlFor="resident-account-password">Initial login password<span className="required">*</span></label>
                                    <div className="resident-password-input">
                                        <input id="resident-account-password" type={showAccountPassword ? "text" : "password"} value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} minLength={8} maxLength={128} autoComplete="new-password" required />
                                        <button type="button" className="resident-password-toggle" onClick={() => setShowAccountPassword((visible) => !visible)} aria-label={showAccountPassword ? "Hide password" : "Show password"} aria-pressed={showAccountPassword}>
                                            {showAccountPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>
                                    <small className="field-hint">A new active user account will be created using the resident’s name, email, and mobile. The Resident role will be assigned automatically. Share this password securely with the resident.</small>
                                </>}
                            </div>}
                            {!resident && <div className="form-group form-group-full">
                                <label htmlFor="resident-tower">Tower (optional)</label>
                                <select id="resident-tower" name="towerId" value={values.towerId} onChange={update} disabled={!values.societyId || loadingTowers}>
                                    <option value="">{loadingTowers ? "Loading towers…" : "No tower selected"}</option>
                                    {towers.map((tower) => <option key={tower.id} value={tower.id}>{tower.name || tower.towerName || tower.id}</option>)}
                                </select>
                                {values.towerId && <small className="field-hint">Selected tower: {towers.find((tower) => tower.id === values.towerId)?.name || "Tower"}</small>}
                                <small className="field-hint">Optional. Selecting a tower filters the unit list below.</small>
                            </div>}
                            {!resident && <div className="form-group form-group-full">
                                <label htmlFor="resident-unit">Unit{["PRIMARY_OWNER", "CO_OWNER", "TENANT"].includes(values.role) && <span className="required">*</span>}</label>
                                <select id="resident-unit" name="unitId" value={values.unitId} onChange={update} required={["PRIMARY_OWNER", "CO_OWNER", "TENANT"].includes(values.role)} disabled={Boolean(createdResidentId) || !values.societyId || loadingUnits || loadingTowerFloors || (Boolean(values.role) && !["PRIMARY_OWNER", "CO_OWNER", "TENANT"].includes(values.role))}>
                                    <option value="">
                                        {loadingUnits || loadingTowerFloors
                                            ? "Loading units…"
                                            : visibleUnits.length === 0
                                                ? values.towerId ? "No units in this tower" : "No units in this society"
                                                : "No unit / not assigned"}
                                    </option>
                                    {visibleUnits.map((unit) => <option key={unit.id} value={unit.id}>{unitLocationLabel(unit, floorsById, towersById)}</option>)}
                                </select>
                                {values.unitId && <small className="field-hint">Selected unit: {visibleUnits.find((unit) => unit.id === values.unitId)?.unitNumber || "Unit"}{values.towerId ? ` · Tower: ${towers.find((tower) => tower.id === values.towerId)?.name || "Tower"}` : ""}</small>}
                                <small className="field-hint">Owners and tenants must be assigned a vacant unit. The resident and unit assignment are saved together.</small>
                            </div>}
                            <div className="form-group"><label htmlFor="resident-first-name">First name<span className="required">*</span></label><input id="resident-first-name" name="firstName" value={values.firstName} onChange={update} maxLength={100} autoComplete="given-name" required /></div>
                            <div className="form-group"><label htmlFor="resident-middle-name">Middle name</label><input id="resident-middle-name" name="middleName" value={values.middleName} onChange={update} maxLength={100} /></div>
                            <div className="form-group"><label htmlFor="resident-last-name">Last name<span className="required">*</span></label><input id="resident-last-name" name="lastName" value={values.lastName} onChange={update} maxLength={100} autoComplete="family-name" required /></div>
                            <div className="form-group"><label htmlFor="resident-dob">Date of birth</label><input id="resident-dob" name="dateOfBirth" type="date" value={values.dateOfBirth} onChange={update} max={new Date().toISOString().slice(0, 10)} /></div>
                            <div className="form-group form-group-full">
                                <label htmlFor="resident-profile-picture">Profile picture</label>
                                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                                    <span style={{ width: 64, height: 64, borderRadius: "50%", overflow: "hidden", display: "grid", placeItems: "center", background: "var(--surface-2, #f1f5f9)" }}>{picturePreview ? <img src={picturePreview} alt="Resident profile preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <Camera size={22} />}</span>
                                    <div><input id="resident-profile-picture" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file && file.size > 5 * 1024 * 1024) { setError("Profile picture must be 5 MB or smaller."); event.target.value = ""; return; } setError(""); setProfilePicture(file || null); }} /><small className="field-hint">JPG, PNG, or WEBP · Up to 5 MB</small></div>
                                </div>
                            </div>
                            <div className="form-group"><label htmlFor="resident-role">Resident role<span className="required">*</span></label><select id="resident-role" name="role" value={values.role} onChange={update} required disabled={Boolean(createdResidentId)}><option value="">Select a role</option>{RESIDENT_ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
                            {values.role === "FAMILY_MEMBER" && <div className="form-group"><label htmlFor="resident-family-owner">Family member of<span className="required">*</span></label><select id="resident-family-owner" name="familyOwnerId" value={values.familyOwnerId} onChange={update} required disabled={Boolean(createdResidentId) || eligibleFamilyOwners.length === 0}><option value="">{eligibleFamilyOwners.length ? "Select an active owner" : "No active owners found in this society"}</option>{eligibleFamilyOwners.map((owner) => <option key={owner.id} value={owner.id}>{owner.displayName || [owner.firstName, owner.middleName, owner.lastName].filter(Boolean).join(" ")} ({owner.role === "CO_OWNER" ? "Co-owner" : "Primary owner"})</option>)}</select><small className="field-hint">Select the active primary owner or co-owner this resident belongs to.</small></div>}
                            <div className="form-group"><label htmlFor="resident-status">Status</label><select id="resident-status" name="status" value={values.status} onChange={update}>{RESIDENT_STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
                            {!resident && requiredKycTypes.length > 0 && <div key={values.role} className="form-group form-group-full resident-kyc-upload-fields">
                                <h4>Required documents</h4>
                                <p>Upload clear copies as PDF, JPG, or PNG files (up to 10 MB each).</p>
                                {requiredKycTypes.map((documentType) => {
                                    const label = documentType === "AADHAAR"
                                        ? "Aadhaar card"
                                        : documentType === "PAN"
                                            ? "PAN card"
                                            : "Police verification document";
                                    return <div className="form-group" key={documentType}>
                                        <label htmlFor={`resident-document-${documentType}`}>{label}<span className="required">*</span></label>
                                        <input
                                            id={`resident-document-${documentType}`}
                                            type="file"
                                            accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                                            required
                                            onChange={(event) => {
                                                const file = event.target.files?.[0];
                                                if (file && file.size > 10 * 1024 * 1024) {
                                                    setError(`${label} must be 10 MB or smaller.`);
                                                    event.target.value = "";
                                                    return;
                                                }
                                                setError("");
                                                setKycFiles((current) => ({ ...current, [documentType]: file || null }));
                                                setUploadedKycFiles((current) => ({ ...current, [documentType]: false }));
                                            }}
                                        />
                                        {kycFiles[documentType] && <small className="field-hint">Selected: {kycFiles[documentType].name}</small>}
                                    </div>;
                                })}
                            </div>}
                        </div>
                    </section>

                    <section className="form-section">
                        <header className="form-section-title"><h3>Contact details</h3><span>Used for resident communication</span></header>
                        <div className="form-grid">
                            <div className="form-group"><label htmlFor="resident-mobile">Mobile number<span className="required">*</span></label><input id="resident-mobile" name="mobile" type="tel" value={values.mobile} onChange={update} {...phoneInputProps} autoComplete="tel" required />{touchedPhones.mobile && values.mobile.trim() && !PHONE_PATTERN.test(values.mobile.trim()) && <small className="phone-guidance">Mobile number must be 10 digits.</small>}</div>
                            <div className="form-group"><label htmlFor="resident-alternate-mobile">Alternate mobile</label><input id="resident-alternate-mobile" name="alternateMobile" type="tel" value={values.alternateMobile} onChange={update} {...phoneInputProps} />{touchedPhones.alternateMobile && values.alternateMobile.trim() && !PHONE_PATTERN.test(values.alternateMobile.trim()) && <small className="phone-guidance">Mobile number must be 10 digits.</small>}</div>
                            <div className="form-group form-group-full"><label htmlFor="resident-email">Email{!resident && accountMode === "new" && <span className="required">*</span>}</label><input id="resident-email" name="email" type="email" value={values.email} onChange={update} maxLength={255} autoComplete="email" required={!resident && accountMode === "new"} /></div>
                        </div>
                    </section>

                    <section className="form-section">
                        <header className="form-section-title"><h3>Emergency contact</h3><span>Optional contact for urgent situations</span></header>
                        <div className="form-grid">
                            <div className="form-group"><label htmlFor="resident-emergency-name">Contact name</label><input id="resident-emergency-name" name="emergencyContactName" value={values.emergencyContactName} onChange={update} maxLength={255} /></div>
                            <div className="form-group"><label htmlFor="resident-emergency-mobile">Contact mobile</label><input id="resident-emergency-mobile" name="emergencyContactMobile" type="tel" value={values.emergencyContactMobile} onChange={update} {...phoneInputProps} />{touchedPhones.emergencyContactMobile && values.emergencyContactMobile.trim() && !PHONE_PATTERN.test(values.emergencyContactMobile.trim()) && <small className="phone-guidance">Mobile number must be 10 digits.</small>}</div>
                            <div className="form-group"><label htmlFor="resident-emergency-relation">Relationship</label><input id="resident-emergency-relation" name="emergencyContactRelation" value={values.emergencyContactRelation} onChange={update} maxLength={100} placeholder="e.g. Spouse" /></div>
                            <div className="form-group form-group-full"><label htmlFor="resident-remarks">Notes</label><textarea id="resident-remarks" name="remarks" value={values.remarks} onChange={update} rows="3" placeholder="Optional notes" /></div>
                        </div>
                        <label className="resident-visibility-option">
                            <input type="checkbox" name="directoryPhoneVisible" checked={values.directoryPhoneVisible} onChange={update} />
                            <span>Show this resident’s phone number in the society directory</span>
                        </label>
                    </section>
                </div>

                <footer className="society-form-footer">
                    <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="submit" className="btn-primary" disabled={saving || loadingSocieties || (resident && (loadingResidentRoleUsers || !values.userId)) || (!resident && (societies.length === 0 || (accountMode === "existing" && (loadingResidentRoleUsers || !values.userId)) || (accountMode === "new" && !accountPassword)))}>{saving ? "Saving…" : resident ? "Save changes" : "Add resident"}</button>
                </footer>
            </form>
        </section>
    );
};

export default ResidentForm;
