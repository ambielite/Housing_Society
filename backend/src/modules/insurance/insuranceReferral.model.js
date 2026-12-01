const { DataTypes } = require('sequelize');
const sequelize = require('../../config/database');
module.exports = sequelize.define('InsuranceReferral', {
  id:{type:DataTypes.UUID,defaultValue:DataTypes.UUIDV4,primaryKey:true},
  offerId:{type:DataTypes.UUID,allowNull:false,field:'offer_id'},partnerId:{type:DataTypes.UUID,allowNull:false,field:'partner_id'},
  residentId:{type:DataTypes.UUID,allowNull:false,field:'resident_id'},userId:{type:DataTypes.UUID,allowNull:false,field:'user_id'},
  societyId:{type:DataTypes.UUID,allowNull:false,field:'society_id'},status:{type:DataTypes.STRING(32),allowNull:false,defaultValue:'REQUESTED'},
  consentGiven:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false,field:'consent_given'},
  consentTextVersion:{type:DataTypes.STRING(40),allowNull:false,field:'consent_text_version'},consentText:{type:DataTypes.TEXT,allowNull:false,field:'consent_text'},
  consentMetadata:{type:DataTypes.JSONB,allowNull:false,defaultValue:{},field:'consent_metadata'},
  consentTimestamp:{type:DataTypes.DATE,allowNull:false,field:'consent_timestamp'},contactInformationSharedAt:{type:DataTypes.DATE,field:'contact_information_shared_at'},
  requestedAt:{type:DataTypes.DATE,allowNull:false,field:'requested_at'},lastStatusUpdatedAt:{type:DataTypes.DATE,allowNull:false,field:'last_status_updated_at'},
  cancelledAt:{type:DataTypes.DATE,field:'cancelled_at'},followUpAt:{type:DataTypes.DATE,field:'follow_up_at'},
  administrativeNotes:{type:DataTypes.TEXT,field:'administrative_notes'},updatedBy:{type:DataTypes.UUID,field:'updated_by'},
  createdAt:{type:DataTypes.DATE,allowNull:false,field:'created_at'},updatedAt:{type:DataTypes.DATE,allowNull:false,field:'updated_at'},
},{tableName:'insurance_referrals',timestamps:true,underscored:true});
