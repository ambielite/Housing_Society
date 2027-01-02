const express = require('express');
const authRoutes = require('../modules/auth/auth.routes');
const usersRoutes = require('../modules/users/users.routes');
const rbacRoutes = require('../modules/rbac/rbac.routes');

const parkingRoutes = require('../modules/parking/parking.routes');
const vehiclesRoutes = require('../modules/vehicles/vehicles.routes');

const vendorsRoutes = require('../modules/vendors/vendors.routes');
const approvalsRoutes = require('../modules/approvals/approvals.routes');
const procurementRoutes = require('../modules/procurement/procurement.routes');
const bulkPurchasingRoutes = require('../modules/bulk-purchasing/bulk-purchasing.routes');
const purchaseOrdersRoutes = require('../modules/purchase-orders/purchase-orders.routes');
const vendorInvoicesRoutes = require('../modules/purchase-orders/vendor-invoices.routes');

const gatesRoutes = require('../modules/gates/gates.routes');
const visitorsRoutes = require('../modules/visitors/visitors.routes');
const deliveriesRoutes = require('../modules/deliveries/deliveries.routes');

const amenitiesRoutes = require('../modules/amenities/amenities.routes');
const amenityBookingsRoutes = require('../modules/amenity-bookings/amenity-bookings.routes');

const helpdeskSetupRoutes = require('../modules/helpdesk-setup/helpdesk-setup.routes');
const ticketsRoutes = require('../modules/tickets/tickets.routes');
const slaRoutes = require('../modules/sla/sla.routes');

const documentFoldersRoutes = require('../modules/document-folders/document-folders.routes');
const documentAccessRoutes = require('../modules/document-access/document-access.routes');

const utilitySetupRoutes = require('../modules/utility-setup/utility-setup.routes');
const meterReadingsRoutes = require('../modules/meter-readings/meter-readings.routes');

const reportsCenterRoutes = require('../modules/reports-center/reports-center.routes');
const residentDashboardRoutes = require('../modules/resident-dashboard/resident-dashboard.routes');
const residentComplaintsRoutes = require('../modules/resident-complaints/resident-complaints.routes');
const residentAmenitiesRoutes = require('../modules/resident-amenities/resident-amenities.routes');
const residentBillsRoutes = require('../modules/resident-bills/resident-bills.routes');
const kidsActivitiesRoutes = require('../modules/kids-activities/kids-activities.routes');
const advertisementsRoutes = require('../modules/advertisements/advertisements.routes');
const insuranceRoutes = require('../modules/insurance/insurance.routes');
const propertyClassifiedRoutes = require('../modules/community/classified/property.routes');
const homeCareRoutes = require('../modules/home-care/homeCare.routes');
const websiteContentRoutes = require('../modules/website-content/website-content.routes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/rbac', rbacRoutes);

router.use('/parking', parkingRoutes);
router.use('/vehicles', vehiclesRoutes);

router.use('/vendors', vendorsRoutes);
router.use('/approvals', approvalsRoutes);
router.use('/procurement', procurementRoutes);
router.use('/bulk-purchasing', bulkPurchasingRoutes);
router.use('/purchase-orders', purchaseOrdersRoutes);
router.use('/vendor-invoices', vendorInvoicesRoutes);

router.use('/gates', gatesRoutes);
router.use('/visitors', visitorsRoutes);
router.use('/deliveries', deliveriesRoutes);

router.use('/amenities', amenitiesRoutes);
router.use('/amenity-bookings', amenityBookingsRoutes);

router.use('/helpdesk-setup', helpdeskSetupRoutes);
router.use('/tickets', ticketsRoutes);
router.use('/sla', slaRoutes);

router.use('/document-vault', documentFoldersRoutes);
router.use('/document-access', documentAccessRoutes);

router.use('/utilities', utilitySetupRoutes);
router.use('/meter-readings', meterReadingsRoutes);

router.use('/reports-center', reportsCenterRoutes);
router.use('/resident-dashboard', residentDashboardRoutes);
router.use('/resident-complaints', residentComplaintsRoutes);
router.use('/resident-amenities', residentAmenitiesRoutes);
router.use('/resident-bills', residentBillsRoutes);
router.use('/kids-activities', kidsActivitiesRoutes);
router.use('/advertisements', advertisementsRoutes);
router.use('/insurance', insuranceRoutes);
router.use('/community/classifieds', propertyClassifiedRoutes);
router.use('/home-care', homeCareRoutes);
router.use('/website-content', websiteContentRoutes);

module.exports = router;
